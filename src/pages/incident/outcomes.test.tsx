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

const MIN = 60_000;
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
  it("somebody who did decide is somebody who decided", async () => {
    const { state } = await approving(() => json(202, {}));
    state.detail = () => json(200, taken("U0AAAA111"));
    await reread();
    expect(await within(dialog()).findByRole("alert")).toHaveTextContent("Somebody decided this already.");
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
});
