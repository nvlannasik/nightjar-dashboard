import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { queryClient } from "../../api/queryClient";
import type { components } from "../../api/schema";
import { waiting } from "../../test/incidents";
import { apiError, json } from "../../test/harness";
import { fixedClock, open } from "../../test/incident";

fixedClock();
type D = components["schemas"]["IncidentDetail"];

const user = () => userEvent.setup();
const lapsed = (): D => ({ ...waiting, progress: { stage: "no_fix", until: null }, remediations: [{ ...waiting.remediations[0]!, status: "rejected", approved_by: null, result: "expired (approval window passed)" }] });
const taken = (by: string): D => ({ ...waiting, progress: { stage: "applying", until: null }, remediations: [{ ...waiting.remediations[0]!, status: "executing", approved_by: { id: by, name: null } }] });
const dialog = () => screen.getByRole("dialog");
const reread = () => act(async () => { await queryClient.invalidateQueries({ queryKey: ["incident", 302] }); });
const later = (ms = 700) => vi.setSystemTime(Date.now() + ms);

/** Opens the page, the approve dialog, and returns what can be changed under it. */
async function approving(post: () => Response | Promise<Response>) {
  const state: { detail: () => Response } = { detail: () => json(200, waiting) };
  const { seen } = await open(waiting, "admin", "/incidents/302", { "GET /incidents/302": () => state.detail(), "POST /remediations/501/decision": post });
  await user().click(screen.getByRole("button", { name: "Approve" }));
  await screen.findByRole("dialog");
  later();
  return { seen, state };
}
const press = async () => { await user().click(within(dialog()).getByRole("button", { name: /^Approve and/ })); };

describe("what the dialog says is true", () => {
  it("the agent's sweep of a proposal nobody answered says that the window passed, not that somebody decided", async () => {
    const { state } = await approving(() => json(202, {}));
    state.detail = () => json(200, lapsed());
    await reread();
    expect(await within(dialog()).findByRole("alert")).toHaveTextContent("The approval window has passed. Nothing ran.");
    expect(dialog()).not.toHaveTextContent("Somebody decided");
    expect(within(dialog()).getByRole("button", { name: "Close" })).toBeInTheDocument();
  });
  it("it says that it was decided, whoever did it", async () => {
    const { state } = await approving(() => json(202, {}));
    state.detail = () => json(200, taken("U0AAAA111"));
    await reread();
    expect(await within(dialog()).findByRole("alert")).toHaveTextContent("This was decided already.");
  });
  it("a lost answer is not 'nothing ran': it is not known, until a read says; the window ending changes nothing of that", async () => {
    const { state } = await approving(() => apiError(504, "error", "gateway timeout"));
    state.detail = () => apiError(503, "unavailable", "down");
    await press();
    expect(await within(dialog()).findByRole("alert")).toHaveTextContent("It is not known whether this was taken. Reading the incident again.");
    // nothing can be read yet: the buttons are gone, and nothing is claimed
    expect(within(dialog()).queryByRole("button", { name: /^Approve and/ })).toBeNull();
  });
  it("no answer at all (the network) is the same, and the read that follows says it was taken by the reader", async () => {
    const { seen, state } = await approving(() => { throw new TypeError("network"); });
    state.detail = () => apiError(503, "unavailable", "down");
    await press();
    expect(await within(dialog()).findByRole("alert")).toHaveTextContent("It is not known whether this was taken.");
    state.detail = () => json(200, taken("dashboard:alice"));
    await reread();
    await waitFor(() => expect(within(dialog()).getByRole("alert")).toHaveTextContent("It was taken: the fix is running."));
    expect(seen.filter((s) => s.method === "POST")).toHaveLength(1);
    expect(within(dialog()).getByRole("button", { name: "Close" })).toBeInTheDocument();
  });
  it("a lost answer, and a read that says it did not land: it was not taken, and the buttons are back for one more press", async () => {
    let n = 0;
    const { seen, state } = await approving(() => (++n === 1 ? apiError(502, "error", "bad gateway") : json(202, {})));
    state.detail = () => apiError(503, "unavailable", "down");
    await press();
    await within(dialog()).findByText(/not known/);
    state.detail = () => json(200, waiting);
    await reread();
    await waitFor(() => expect(within(dialog()).getByRole("alert")).toHaveTextContent("It was not taken."));
    later();
    await press();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(seen.filter((s) => s.method === "POST")).toHaveLength(2);
  });
  it("accepted, and the next read fails: the block has no live buttons, and says what it waits for", async () => {
    const { state } = await approving(() => json(202, { status: "executing" }));
    state.detail = () => apiError(503, "unavailable", "down");
    await press();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const block = document.querySelector<HTMLElement>(".nj-block")!;
    expect(within(block).queryByRole("button")).toBeNull();
    expect(block).toHaveTextContent("Your decision was sent. Reading the incident again.");
    expect(screen.getAllByRole("status").some((s) => s.textContent === "Your decision was sent. Reading the incident again.")).toBe(true);
  });
  it("a fix that has finished since is 'taken', not 'running'", async () => {
    const { state } = await approving(() => { throw new TypeError("network"); });
    state.detail = () => apiError(503, "unavailable", "down");
    await press();
    await within(dialog()).findByText(/not known/);
    const done = taken("dashboard:alice");
    state.detail = () => json(200, { ...done, remediations: [{ ...done.remediations[0]!, status: "succeeded" }] });
    await reread();
    await waitFor(() => expect(within(dialog()).getByRole("alert")).toHaveTextContent(/^It was taken\.$/));
  });
});

describe("what an answer of 500 or more, or a refusal for the role, is", () => {
  it.each([500, 502, 520, 524, 530])("an answer of %i is a lost answer: not known, not 'failed'", async (status) => {
    const { state } = await approving(() => apiError(status, "error", "gateway"));
    state.detail = () => apiError(503, "unavailable", "down");
    await press();
    expect(await within(dialog()).findByRole("alert")).toHaveTextContent("It is not known whether this was taken.");
  });
  it("a refusal because the reader is no admin stands in the dialog, and me is read again; the page is not replaced", async () => {
    const { seen } = await approving(() => apiError(403, "forbidden", "admin only"));
    const reads = () => seen.filter((s) => s.path === "/auth/me").length;
    const before = reads();
    await press();
    expect(await within(dialog()).findByRole("alert")).toHaveTextContent("Only an admin can decide here.");
    expect(screen.queryByText(/You cannot open this page/)).toBeNull();
    await waitFor(() => expect(reads()).toBeGreaterThan(before));
  });
});

describe("a decision whose answer was lost is followed as unknown", () => {
  const NOT_KNOWN = "It is not known whether your decision was taken. Reading the incident again.";
  const blockOf = () => document.querySelector<HTMLElement>(".nj-block")!;
  const lose = async () => {
    const a = await approving(() => apiError(504, "error", "gateway timeout"));
    a.state.detail = () => apiError(503, "unavailable", "down");
    await press();
    await within(dialog()).findByText(/not known/);
    return a;
  };
  const closeDialog = async () => {
    await user().click(within(dialog()).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  };
  it("the dialog is closed, the reads fail: no buttons, and the block and the status line say it is not known", async () => {
    await lose();
    await closeDialog();
    expect(within(blockOf()).queryByRole("button")).toBeNull();
    expect(blockOf()).toHaveTextContent(NOT_KNOWN);
    expect(screen.getAllByRole("status").some((s) => s.textContent === NOT_KNOWN)).toBe(true);
  });
  it("a read that says the fix still waits ends it: the block's Approve is back and works", async () => {
    const { state } = await lose();
    await closeDialog();
    state.detail = () => json(200, waiting);
    await reread();
    await waitFor(() => expect(within(blockOf()).getByRole("button", { name: "Approve" })).toBeInTheDocument());
    expect(screen.getAllByRole("status").some((s) => s.textContent === NOT_KNOWN)).toBe(false);
    await user().click(within(blockOf()).getByRole("button", { name: "Approve" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });
  it("the dialog closed before any read: no buttons, then the buttons", async () => {
    const { state } = await lose();
    await closeDialog();
    expect(within(blockOf()).queryByRole("button")).toBeNull();
    state.detail = () => json(200, waiting);
    await reread();
    await waitFor(() => expect(within(blockOf()).getByRole("button", { name: "Reject" })).toBeInTheDocument());
  });
  it("a read that shows anything else goes on as after an accepted decision", async () => {
    const { state } = await lose();
    await closeDialog();
    state.detail = () => json(200, taken("dashboard:alice"));
    await reread();
    await waitFor(() => expect(blockOf()).toHaveTextContent("Applying the fix"));
    expect(blockOf()).not.toHaveTextContent("not known");
  });
  it("an accepted decision and one read that still says needs_you: no buttons", async () => {
    const { state } = await approving(() => json(202, { status: "executing" }));
    state.detail = () => json(200, waiting);
    await press();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await reread();
    expect(within(blockOf()).queryByRole("button")).toBeNull();
    expect(blockOf()).toHaveTextContent("Your decision was sent. Reading the incident again.");
  });
});
