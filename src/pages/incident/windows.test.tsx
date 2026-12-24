import { act, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "../../api/queryClient";
import type { components } from "../../api/schema";
import { incidents, NOW, openCount } from "../../test/fixtures";
import { waiting } from "../../test/incidents";
import { apiError, json, meOf, mockApi, renderApp } from "../../test/harness";
import { ago, check, fixedClock, MIN } from "../../test/incident";

fixedClock();
type D = components["schemas"]["IncidentDetail"];

const NOT_KNOWN = "It is not known whether your decision was taken. Reading the incident again.";
const ends = (ms: number): D => ({ ...waiting, progress: { stage: "needs_you", until: new Date(Date.parse(NOW) + ms).toISOString() } });
const proposed = (o: Partial<D> = {}): D => ({ ...waiting, progress: { stage: "no_fix", until: null }, ...o });
const routes = (state: { d: () => Response | Promise<Response> }, extra: Record<string, () => Response | Promise<Response>> = {}) => ({
  "GET /auth/me": () => json(200, meOf()),
  "GET /incidents/302": () => state.d(),
  "GET /incidents/302/harness": () => json(200, { items: [] }),
  "GET /incidents/open-count": () => json(200, openCount),
  "GET /incidents": () => json(200, incidents),
  ...extra,
});
const settle = (ms = 100) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
// Every timer and the clock are the test's: a window ends when the test says.
const clock = () => { vi.useRealTimers(); vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout", "setInterval", "clearInterval"] }); vi.setSystemTime(new Date(NOW)); };
// React renders between timers only when act exits: the clock goes in steps, as time does.
const reread = () => act(async () => { await queryClient.invalidateQueries({ queryKey: ["incident", 302] }); });
const run = async (ms: number, step = 1_000) => { for (let t = 0; t < ms; t += step) await settle(step); };
const block = () => document.querySelector<HTMLElement>(".nj-block");
const reads = (seen: { method: string; path: string }[], path = "/incidents/302") => seen.filter((s) => s.method === "GET" && s.path === path).length;

describe("the window of a proposal ends", () => {
  afterEach(() => { vi.useRealTimers(); queryClient.clear(); });

  it("the page reads at once, says nothing about nobody or nothing until a read says, and has no live button", async () => {
    clock();
    const state = { d: () => json(200, ends(5_000)) };
    const seen = mockApi(routes(state));
    renderApp("/incidents/302");
    await settle(); await settle();
    expect(within(block()!).getByRole("button", { name: "Approve" })).toBeInTheDocument();
    const before = reads(seen);
    await run(6_000);
    expect(reads(seen)).toBeGreaterThan(before);
    expect(block()).toHaveTextContent("The approval window has passed");
    expect(block()).toHaveTextContent("Reading the incident again.");
    expect(document.querySelector(".nj-way")).toHaveTextContent("The approval window has passed");
    expect(screen.queryByRole("button", { name: /Approve|Reject/ })).toBeNull();
    for (const s of ["Nobody approved", "nobody approved", "Nothing ran", "expired"]) expect(document.body).not.toHaveTextContent(s);
    // a colleague approved in the last minute: the read says so, and nothing false was said
    state.d = () => json(200, proposed({ progress: { stage: "applying", until: null }, remediations: [{ ...waiting.remediations[0]!, status: "executing", approved_by: { id: "U2", name: "Bob" } }] }));
    await run(3_000);
    expect(block()).toHaveTextContent("Applying the fix");
  });
  it("a read after the window that still says proposed is the proof: nobody approved it in time", async () => {
    clock();
    const state = { d: () => json(200, ends(5_000)) };
    mockApi(routes(state));
    renderApp("/incidents/302");
    await settle(); await settle();
    await run(6_000);
    state.d = () => json(200, proposed());
    await run(3_000);
    expect(block()).toBeNull();
    expect(document.querySelector(".nj-way")).toHaveTextContent("nobody approved it in time");
  });
  it("a decision whose answer was lost stays unknown past the 3 minutes, and the reading slows down to the normal interval", { timeout: 120_000 }, async () => {
    clock();
    const state = { d: () => json(200, waiting) };
    const seen = mockApi(routes(state, { "POST /remediations/501/decision": () => apiError(504, "error", "gateway timeout") }));
    renderApp("/incidents/302");
    await settle(); await settle();
    fireEvent.click(within(block()!).getByRole("button", { name: "Approve" }));
    await settle(700);
    state.d = () => apiError(503, "unavailable", "down");
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /^Approve and/ }));
    await run(2_000);
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Close" }));
    await settle();
    expect(block()).toHaveTextContent(NOT_KNOWN);
    await run(4 * MIN, 5_000);
    expect(block()).toHaveTextContent(NOT_KNOWN);
    expect(within(block()!).queryByRole("button")).toBeNull();
    // 2 s reads for 3 minutes (about 90), then one a minute (about 1)
    const n = reads(seen);
    await run(3 * MIN, 5_000);
    expect(reads(seen) - n).toBeLessThanOrEqual(4);
    expect(block()).toHaveTextContent(NOT_KNOWN);
  });
});

describe("a fix that ran and has no check yet", () => {
  afterEach(() => { vi.useRealTimers(); queryClient.clear(); });
  const ran = (o: Partial<D["remediations"][number]> = {}): D => proposed({ remediations: [{ ...waiting.remediations[0]!, status: "succeeded", approved_by: { id: "U1", name: "Alice" }, executed_at: ago(5_000), ...o }] });

  it("is read every 2 s and told as 'ran, waiting for the check' for 30 s, then as not checked", async () => {
    clock();
    const state = { d: () => json(200, ran()) };
    const seen = mockApi(routes(state));
    renderApp("/incidents/302");
    await settle(); await settle();
    expect(block()).toHaveTextContent("The fix ran");
    expect(block()).toHaveTextContent("Waiting for the check");
    expect(document.querySelector(".nj-way")).toHaveTextContent("waiting for the check");
    const n = reads(seen);
    await run(10_000);
    expect(reads(seen) - n).toBeGreaterThanOrEqual(4);
    await run(25_000, 5_000);
    expect(block()).toBeNull();
    expect(document.querySelector(".nj-way")).toHaveTextContent("not checked");
    expect(document.querySelector(".nj-way")).not.toHaveTextContent("no verdict");
  });
  it("its check arrives meanwhile: the block goes on as 'Checking the fix'", async () => {
    clock();
    const state = { d: () => json(200, ran()) };
    mockApi(routes(state));
    renderApp("/incidents/302");
    await settle(); await settle();
    const r = ran().remediations[0]!;
    state.d = () => json(200, { ...ran(), progress: { stage: "checking", until: new Date(Date.parse(NOW) + 4 * MIN).toISOString() }, remediations: [{ ...r, check: check({ status: "pending" }) }] });
    await run(3_000);
    expect(block()).toHaveTextContent("Checking the fix");
    expect(block()).not.toHaveTextContent("Waiting for the check");
  });
});

describe("the dialog says what is true while it is open", () => {
  afterEach(() => { vi.useRealTimers(); queryClient.clear(); });
  const dialog = () => within(screen.getByRole("dialog"));
  async function opened(state: { d: () => Response | Promise<Response> }) {
    clock();
    mockApi(routes(state));
    renderApp("/incidents/302");
    await settle(); await settle();
    fireEvent.click(within(block()!).getByRole("button", { name: "Approve" }));
    await settle(700);
  }
  it("names the action as code", async () => {
    await opened({ d: () => json(200, waiting) });
    expect(dialog().getByText("k8s_set_resources").tagName).toBe("CODE");
  });
  it("the incident is resolved meanwhile: it says so, and that nothing was sent, not the window's sentence", async () => {
    const state = { d: () => json(200, waiting) };
    await opened(state);
    state.d = () => json(200, { ...waiting, resolved_at: ago(MIN), progress: { stage: "cleared", until: null } });
    await reread(); await run(1_000);
    expect(dialog().getByRole("alert")).toHaveTextContent("The incident is resolved. Nothing was sent.");
    expect(screen.getByRole("dialog")).not.toHaveTextContent("window");
    expect(dialog().queryByRole("button", { name: /^Approve and/ })).toBeNull();
  });
  it("the window ends meanwhile: it reads again and has no live button, then says nothing ran once a read says so", async () => {
    const state = { d: () => json(200, ends(20_000)) };
    await opened(state);
    await run(21_000);
    expect(dialog().getByRole("alert")).toHaveTextContent("The approval window has passed. Reading the incident again.");
    expect(dialog().queryByRole("button", { name: /^Approve and/ })).toBeNull();
    state.d = () => json(200, proposed());
    await run(3_000);
    expect(dialog().getByRole("alert")).toHaveTextContent("The approval window has passed. Nothing ran.");
  });
});

describe("residuals of the last review", () => {
  afterEach(() => { vi.useRealTimers(); queryClient.clear(); });
  const applying = (): D => proposed({ progress: { stage: "applying", until: null }, remediations: [{ ...waiting.remediations[0]!, status: "executing", approved_by: { id: "U2", name: "Bob" } }] });
  const slow = (ms: number, f: () => Response) => () => new Promise<Response>((r) => setTimeout(() => r(f()), ms));
  const press = async () => {
    fireEvent.click(within(block()!).getByRole("button", { name: "Approve" }));
    await settle(700);
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /^Approve and/ }));
  };
  const up = async (state: { d: () => Response | Promise<Response> }, extra: Record<string, () => Response | Promise<Response>> = {}) => {
    clock();
    const seen = mockApi(routes(state, extra));
    renderApp("/incidents/302");
    await settle(); await settle();
    return seen;
  };

  it("reads that take 2.5 s are not dropped by the next one: the first answer is used", { timeout: 60_000 }, async () => {
    const state = { d: () => json(200, ends(5_000)) as Response | Promise<Response> };
    await up(state);
    state.d = slow(2_500, () => json(200, applying()));
    await run(12_000, 500);
    expect(block()).toHaveTextContent("Applying the fix");
  });
  it("a lost decision past the window's end: the block, the way and the dialog say it is not known, and no button is live", { timeout: 120_000 }, async () => {
    const state = { d: () => json(200, ends(60_000)) as Response | Promise<Response> };
    const seen = await up(state, { "POST /remediations/501/decision": () => apiError(504, "error", "gateway timeout") });
    await press();
    state.d = () => apiError(503, "unavailable", "down");
    await run(2_000);
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Close" }));
    await settle();
    expect(block()).toHaveTextContent(NOT_KNOWN);
    await run(70_000, 5_000);
    expect(block()).toHaveTextContent(NOT_KNOWN);
    expect(block()).toHaveTextContent("The approval window has passed");
    expect(document.querySelector(".nj-way")).toHaveTextContent("The approval window has passed");
    expect(screen.queryByRole("button", { name: /^(Approve|Reject)/ })).toBeNull();
    // After 3 minutes the reading goes at the normal interval, not every 2 s.
    await run(3 * MIN, 5_000);
    const n = reads(seen);
    await run(3 * MIN, 5_000);
    expect(reads(seen) - n).toBeLessThanOrEqual(4);
    expect(block()).toHaveTextContent(NOT_KNOWN);
  });
  it("an accepted decision followed by 3 minutes of failed reads is still followed, until a read made after it comes", { timeout: 120_000 }, async () => {
    const state = { d: () => json(200, waiting) as Response | Promise<Response> };
    await up(state, { "POST /remediations/501/decision": () => json(202, { status: "executing" }) });
    await press();
    state.d = () => apiError(503, "unavailable", "down");
    await run(4 * MIN, 5_000);
    expect(block()).toHaveTextContent("Your decision was sent");
    expect(screen.queryByRole("button", { name: /^(Approve|Reject)/ })).toBeNull();
    state.d = () => json(200, ends(10 * MIN));
    await run(70_000, 5_000);
    expect(screen.getByRole("button", { name: "Approve" })).toBeInTheDocument();
  });
  it("a refusal for a role (403) keeps the page: the harness is not read again, and the dialog has only Close", async () => {
    const state = { d: () => json(200, waiting) as Response | Promise<Response> };
    let denied = false;
    const seen = await up(state, {
      "GET /incidents/302/harness": () => (denied ? apiError(403, "forbidden", "your role cannot do this") : json(200, { items: [] })),
      "POST /remediations/501/decision": () => apiError(403, "forbidden", "your role cannot do this"),
    });
    denied = true;
    const n = reads(seen, "/incidents/302/harness");
    await press();
    await settle(300);
    expect(reads(seen, "/incidents/302/harness")).toBe(n);
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByRole("alert")).toHaveTextContent("Only an admin can decide here.");
    expect(dialog.queryByRole("button", { name: /^Approve and/ })).toBeNull();
    expect(dialog.getByRole("button", { name: "Close" })).toBeInTheDocument();
  });
  it("a pull request opened a moment ago says so, with its link and no word about a check", async () => {
    const r = { ...waiting.remediations[0]!, status: "succeeded" as const, params: { ...waiting.remediations[0]!.params, gitops: true }, result: "https://git.example/pr/1", executed_at: ago(5_000), approved_by: { id: "U1", name: "Alice" } };
    await up({ d: () => json(200, proposed({ remediations: [r] })) });
    expect(block()).toHaveTextContent("Pull request opened");
    expect(within(block()!).getByRole("link", { name: /^Open the pull request/ })).toHaveAttribute("href", "https://git.example/pr/1");
    expect(block()).not.toHaveTextContent(/check|The fix ran/);
  });
  it("a cordon that ran a moment ago has no check to wait for", async () => {
    const r = { ...waiting.remediations[0]!, action: "k8s_cordon", params: { node: "worker1" }, status: "succeeded" as const, result: "ok", executed_at: ago(5_000), approved_by: { id: "U1", name: "Alice" } };
    await up({ d: () => json(200, proposed({ remediations: [r] })) });
    expect(block()).toHaveTextContent("The fix ran");
    expect(block()).not.toHaveTextContent("check");
  });
});
