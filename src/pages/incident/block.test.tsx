import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { components } from "../../api/schema";
import { incident } from "../../test/fixtures";
import { waiting } from "../../test/incidents";
import { apiError, json, type Seen } from "../../test/harness";
import { ago, check, fixedClock, MIN, open } from "../../test/incident";

fixedClock();
type D = components["schemas"]["IncidentDetail"];
type R = components["schemas"]["Remediation"];

const block = () => document.querySelector<HTMLElement>(".nj-block")!;
const rem = (o: Partial<R>): R => ({ ...waiting.remediations[0]!, status: "succeeded", executed_at: ago(9 * MIN), created_at: ago(10 * MIN), approved_by: { id: "U1", name: "Alice" }, ...o });
const at = (stage: components["schemas"]["Progress"]["stage"], until: string | null, r: R, o: Partial<D> = {}): D => ({ ...waiting, progress: { stage, until }, remediations: [r], ...o });

describe("a fix that waits for you", () => {
  it("stands first on the page, says what it does and why, and an admin can reject or approve it", async () => {
    await open(waiting);
    expect(document.querySelector(".nj-page")!.firstElementChild).toBe(block());
    expect(block()).toHaveClass("nj-block--needs");
    const b = within(block());
    expect(b.getByText("Needs your approval")).toBeInTheDocument();
    expect(b.getByText("Set the memory limit of orders-api to 384Mi")).toBeInTheDocument();
    expect(b.getByText(/Its order cache grew from 90Mi/)).toBeInTheDocument();
    expect(b.getByRole("button", { name: "Reject" })).toBeInTheDocument();
    expect(b.getByRole("button", { name: "Approve" })).toBeInTheDocument();
    expect(b.queryByText("Only an admin can decide here.")).toBeNull();
  });
  it.each(["developer", "read_only"])("for a %s it leads to the thread, and says who can decide here", async (role) => {
    await open(waiting, role);
    const b = within(block());
    expect(b.getByRole("link", { name: /Decide in Slack/ })).toHaveAttribute("href", "https://slack.com/app_redirect?channel=C0EXAMPLE1&message_ts=1797900000.000100");
    expect(b.getByText("Only an admin can decide here.")).toBeInTheDocument();
    expect(b.queryByRole("button")).toBeNull();
  });
  it("past its window by the clock nobody can say yes, and nothing is claimed until a read says: the block and the way read again", async () => {
    await open({ ...waiting, progress: { stage: "needs_you", until: ago(MIN) } });
    expect(block()).toHaveTextContent("The approval window has passed");
    expect(within(block()).queryByRole("button")).toBeNull();
    expect(document.querySelector(".nj-way")).toHaveTextContent("Reading the incident again.");
    expect(document.querySelector(".nj-way")).not.toHaveTextContent("expired");
  });
  it("an admin with nothing proposed to decide on is led to the thread", async () => {
    await open({ ...waiting, remediations: [] });
    expect(within(block()).queryByRole("button")).toBeNull();
    expect(within(block()).getByRole("link", { name: /Decide in Slack/ })).toBeInTheDocument();
  });
});

describe("the other blocks, only while the incident is open", () => {
  it("applying: working, what it does", async () => {
    await open(at("applying", null, rem({ status: "executing", executed_at: null })));
    expect(block()).toHaveClass("nj-block--working");
    expect(block()).toHaveTextContent("Applying the fix");
    expect(block()).toHaveTextContent("Set the memory limit of orders-api to 384Mi");
  });
  it("checking: how long is left, what it does, and what the agent will do", async () => {
    await open(at("checking", ago(-3 * MIN), rem({ check: check({ due_at: ago(-3 * MIN) }) })));
    expect(block()).toHaveClass("nj-block--working");
    expect(block()).toHaveTextContent("Checking the fix 3 min left");
    expect(block()).toHaveTextContent("The agent looks again when the time is up and writes the result in the thread.");
  });
  it("waiting for a pull request: the address is the first http(s) one of the result", async () => {
    const r = rem({ result: "PR opened: https://git.example/shop/deploy/pull/18 and https://other.example", check: check({ status: "awaiting" }) });
    await open(at("checking", null, r));
    expect(block()).toHaveTextContent("Pull request to merge");
    expect(block()).toHaveTextContent("The check starts once the change is merged and applied.");
    expect(within(block()).getByRole("link", { name: /Open the pull request/ })).toHaveAttribute("href", "https://git.example/shop/deploy/pull/18");
  });
  it("a result with no http(s) address has no pull request to open", async () => {
    await open(at("checking", null, rem({ result: "PR opened: javascript:alert(1)", check: check({ status: "awaiting" }) })));
    expect(within(block()).queryByRole("link", { name: /Open the pull request/ })).toBeNull();
  });
  it.each([
    ["the fix did not hold", { check: check({ status: "done", verdict: "unchanged", detail: "1 of 2 pods ready" }) }, "The fix did not hold", "1 of 2 pods ready"],
    ["the fix made it worse", { check: check({ status: "done", verdict: "worse", detail: "3 pods crash now" }) }, "The fix made it worse", "3 pods crash now"],
    ["the fix failed, and says why", { status: "failed", result: "the deployment is paused" }, "The fix failed", "the deployment is paused"],
  ])("%s: failed, with the thread", async (_n, o, title, why) => {
    await open(at("not_held", null, rem(o)));
    expect(block()).toHaveClass("nj-block--failed");
    expect(block()).toHaveTextContent(title);
    expect(block()).toHaveTextContent(why);
    expect(within(block()).getByRole("link", { name: /Open the Slack thread/ })).toHaveAttribute("href", expect.stringContaining("slack.com"));
  });
  it("held: what it did and what the check found", async () => {
    await open(at("held", null, rem({ check: check({ status: "done", verdict: "recovered", detail: "all pods ready" }) })));
    expect(block()).toHaveClass("nj-block--held");
    expect(block()).toHaveTextContent("The fix held");
    expect(block()).toHaveTextContent("all pods ready");
  });
  it("none once the incident is resolved, and none when nothing is being done", async () => {
    await open(at("held", null, rem({ check: check({ status: "done", verdict: "recovered" }) }), { resolved_at: ago(MIN) }));
    expect(block()).toBeNull();
    cleanup();
    await open({ ...incident, progress: { stage: "no_fix", until: null }, remediations: [] });
    expect(block()).toBeNull();
  });
});

/** The dialog takes no answer for 600 ms: the clock is moved past it, as a person who read the question would. */
const later = () => vi.setSystemTime(Date.now() + 700);
const post = (seen: Seen[]) => seen.filter((s) => s.method === "POST");

describe("the decision", () => {
  const user = () => userEvent.setup();
  const answers = (answer: () => Response | Promise<Response>) => ({ "POST /remediations/501/decision": answer });

  it("approving asks first: what it does, where, why, and every parameter, open", async () => {
    await open(waiting);
    await user().click(screen.getByRole("button", { name: "Approve" }));
    const dialog = await screen.findByRole("dialog", { name: "Approve this fix?" });
    const d = within(dialog);
    expect(d.getByText("Set the memory limit of orders-api to 384Mi")).toBeInTheDocument();
    const rows = Object.fromEntries([...dialog.querySelectorAll(".nj-kv > div")].map((r) => [r.querySelector("dt")!.textContent, r.querySelector("dd")!.textContent]));
    expect(rows).toMatchObject({ "Runs on": "dev, deployment shop/orders-api", Why: expect.stringContaining("Its order cache grew"), kind: "deployment", namespace: "shop", name: "orders-api", container: "orders-api", memory_limit: "384Mi" });
    // the reason is the agent's words for people, not a parameter that is sent: it stands once, under Why
    expect(rows).not.toHaveProperty("reason");
    expect(dialog.querySelector("details")).toBeNull();
    expect(d.getByRole("button", { name: "Approve and run it" })).toBeInTheDocument();
    expect(d.queryByText(/pull request/)).toBeNull();
  });
  it("a fix that goes through Git says that it opens a pull request, and the button says so", async () => {
    const pr = { ...waiting, remediations: [{ ...waiting.remediations[0]!, params: { gitops: true, workload: "deployment/shop/orders-api", helmRelease: { name: "orders-api", namespace: "shop" }, changes: [{ field: "limits.memory", from: "256Mi", to: "384Mi" }] } }] };
    await open(pr);
    await user().click(screen.getByRole("button", { name: "Approve" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Opens a pull request. Merging it applies the change.")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Approve and open the pull request" })).toBeInTheDocument();
    expect(dialog).toHaveTextContent(/changes\[\{"field":"limits.memory","from":"256Mi","to":"384Mi"\}\]/);
  });
  it("rejecting asks too: nothing runs, and the agent may propose another", async () => {
    await open(waiting);
    await user().click(screen.getByRole("button", { name: "Reject" }));
    const dialog = await screen.findByRole("dialog", { name: "Reject this fix?" });
    expect(dialog).toHaveTextContent("Nothing runs. The agent may propose another one later.");
    expect(within(dialog).getByRole("button", { name: "Reject it" })).toBeInTheDocument();
  });
  it("cancelling, or Escape, sends nothing", async () => {
    const { seen } = await open(waiting);
    await user().click(screen.getByRole("button", { name: "Approve" }));
    await user().click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await user().click(screen.getByRole("button", { name: "Reject" }));
    await screen.findByRole("dialog");
    await user().keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(post(seen)).toHaveLength(0);
  });
  it("sends the decision with the csrf token, keeps the dialog and shows busy while the call is out, then closes and reads the incident again", async () => {
    let release!: () => void;
    const held = new Promise<void>((r) => { release = r; });
    const { seen } = await open(waiting, "admin", "/incidents/302", answers(async () => { await held; return json(202, { status: "executing" }); }));
    const reads = () => seen.filter((s) => s.method === "GET" && s.path === "/incidents/302").length;
    await user().click(screen.getByRole("button", { name: "Approve" }));
    const go = within(await screen.findByRole("dialog")).getByRole("button", { name: "Approve and run it" });
    later();
    await user().click(go);
    await waitFor(() => expect(go).toHaveAttribute("aria-busy", "true"));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    const before = reads();
    release();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(post(seen)).toEqual([expect.objectContaining({ path: "/remediations/501/decision", body: { decision: "approve" } })]);
    expect(post(seen)[0]!.headers.get("X-CSRF-Token")).toBe("csrf-1");
    await waitFor(() => expect(reads()).toBeGreaterThan(before));
  });
  it("a double tap on the block's button, which the dialog opens under, sends nothing; a press after 700 ms sends once", async () => {
    const { seen } = await open(waiting, "admin", "/incidents/302", answers(() => json(202, { status: "executing" })));
    await user().click(screen.getByRole("button", { name: "Approve" }));
    const go = within(await screen.findByRole("dialog")).getByRole("button", { name: "Approve and run it" });
    vi.setSystemTime(Date.now() + 150);
    fireEvent.click(go); fireEvent.click(go);
    go.focus();
    await user().keyboard("{Enter}{ }");
    expect(post(seen)).toHaveLength(0);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    vi.setSystemTime(Date.now() + 550);
    await user().click(go);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(post(seen)).toHaveLength(1);
  });
  it("rejecting is held the same way", async () => {
    const { seen } = await open(waiting, "admin", "/incidents/302", answers(() => json(200, { status: "rejected" })));
    await user().click(screen.getByRole("button", { name: "Reject" }));
    const go = within(await screen.findByRole("dialog")).getByRole("button", { name: "Reject it" });
    vi.setSystemTime(Date.now() + 150);
    fireEvent.click(go);
    await new Promise((r) => setTimeout(r, 100));
    expect(post(seen)).toHaveLength(0);
  });
  it("closing the dialog puts the focus on the block, which is what the button became", async () => {
    await open(waiting, "admin", "/incidents/302", answers(() => json(202, { status: "executing" })));
    await user().click(screen.getByRole("button", { name: "Approve" }));
    await screen.findByRole("dialog");
    later();
    await user().click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(block()));
  });
  it("a double press, a held Enter, sends one call", async () => {
    let n = 0;
    const { seen } = await open(waiting, "admin", "/incidents/302", answers(async () => { n++; await new Promise((r) => setTimeout(r, 400)); return json(202, { status: "executing" }); }));
    await user().click(screen.getByRole("button", { name: "Approve" }));
    const go = within(await screen.findByRole("dialog")).getByRole("button", { name: "Approve and run it" });
    later();
    fireEvent.click(go); fireEvent.click(go); fireEvent.click(go);
    go.focus();
    await user().keyboard("{Enter>3/}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(n).toBe(1);
    expect(post(seen)).toHaveLength(1);
  });
  it.each([["expired", "The approval window has passed. Nothing ran."], ["already_decided", "This was decided already."]])("%s is said in the dialog, whose button is then Close, and the incident is read again", async (code, words) => {
    const { seen } = await open(waiting, "admin", "/incidents/302", answers(() => apiError(409, code, "refused")));
    await user().click(screen.getByRole("button", { name: "Approve" }));
    const dialog = await screen.findByRole("dialog");
    const reads = () => seen.filter((s) => s.method === "GET" && s.path === "/incidents/302").length;
    const before = reads();
    later();
    await user().click(within(dialog).getByRole("button", { name: "Approve and run it" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(words);
    expect(within(dialog).queryByRole("button", { name: /Approve/ })).toBeNull();
    expect(within(dialog).getByRole("button", { name: "Close" })).toBeInTheDocument();
    await waitFor(() => expect(reads()).toBeGreaterThan(before));
    await user().click(within(dialog).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(post(seen)).toHaveLength(1);
  });
  it("any other failure is said and not sent again by itself; the person may press again", async () => {
    let n = 0;
    const { seen } = await open(waiting, "admin", "/incidents/302", answers(() => (++n === 1 ? apiError(422, "invalid_decision", "the body names neither") : json(202, { status: "executing" }))));
    await user().click(screen.getByRole("button", { name: "Approve" }));
    const dialog = await screen.findByRole("dialog");
    later();
    await user().click(within(dialog).getByRole("button", { name: "Approve and run it" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("The body names neither");
    await new Promise((r) => setTimeout(r, 150));
    expect(post(seen)).toHaveLength(1);
    later();
    await user().click(within(dialog).getByRole("button", { name: "Approve and run it" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(post(seen)).toHaveLength(2);
  });
  it("rejecting sends reject", async () => {
    const { seen } = await open(waiting, "admin", "/incidents/302", answers(() => json(200, { status: "rejected" })));
    await user().click(screen.getByRole("button", { name: "Reject" }));
    later();
    await user().click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Reject it" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(post(seen)[0]!.body).toEqual({ decision: "reject" });
  });
});
