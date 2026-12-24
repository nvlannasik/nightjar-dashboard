import { act, fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "../../api/queryClient";
import { incident, incidents, NOW, openCount } from "../../test/fixtures";
import { waiting } from "../../test/incidents";
import { apiError, json, meOf, mockApi, renderApp } from "../../test/harness";
import { ago, fixedClock, MIN, open } from "../../test/incident";
import { titleOf } from "../../lib/titles";

fixedClock();

const routes = (answer: () => Response | Promise<Response>, id = 112, extra: Record<string, () => Response | Promise<Response>> = {}) => ({
  "GET /auth/me": () => json(200, meOf()),
  [`GET /incidents/${id}`]: answer,
  [`GET /incidents/${id}/harness`]: () => json(200, { items: [] }),
  "GET /incidents/open-count": () => json(200, openCount),
  "GET /incidents": () => json(200, incidents),
  ...extra,
});
const settle = (ms = 100) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
// The clock advances too: every claim ("open for 51m", "check overdue") is read against it.
const clock = () => { vi.useRealTimers(); vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout", "setInterval", "clearInterval"] }); vi.setSystemTime(new Date(NOW)); };
const block = () => document.querySelector<HTMLElement>(".nj-block");

describe("an open page keeps up with the incident", () => {
  afterEach(() => vi.useRealTimers());

  it("replaces a firing page with the resolved one, and a pending check with its verdict, without a reload", async () => {
    clock();
    let n = 0;
    const later = { ...incident, resolved_at: ago(-5 * MIN), progress: { stage: "held" as const, until: null }, remediations: incident.remediations.map((r) => (r.id === 34
      ? { ...r, check: { status: "done", verdict: "recovered", detail: "the alert cleared", checked_at: ago(-6 * MIN), due_at: null } } : r)) };
    mockApi(routes(() => json(200, ++n === 1 ? incident : later)));
    renderApp("/incidents/112");
    await settle(); await settle();
    expect(document.querySelector(".nj-scene__above")).toHaveTextContent("open for 1h 5m");
    expect(document.querySelector(".nj-way")).toHaveTextContent("Checking fix 4");
    await settle(61_000); await settle();
    expect(document.querySelector(".nj-scene__above")).toHaveTextContent(/resolved after 1h 10m/);
    expect(screen.getAllByText(/the alert cleared/).length).toBeGreaterThan(0);
  });
  it("a failed refresh keeps the page and says how old it is", async () => {
    clock();
    let n = 0;
    mockApi(routes(() => (++n === 1 ? json(200, incident) : apiError(503, "unavailable", "down"))));
    renderApp("/incidents/112");
    await settle(); await settle();
    await settle(61_000); await settle();
    expect(document.querySelector(".nj-live")).toHaveTextContent(/^Could not refresh, this is from 1 minute ago$/);
    expect(screen.getByRole("heading", { level: 1, name: titleOf(incident) })).toBeInTheDocument();
    expect(document.querySelector(".nj-scene__above")).toHaveTextContent("open for");
  });
  it("the block that goes from asking to under way is the same element: its colours move, it is not replaced", async () => {
    clock();
    let n = 0;
    const applying = { ...waiting, progress: { stage: "applying" as const, until: null }, remediations: [{ ...waiting.remediations[0]!, status: "executing", approved_by: { id: "dashboard:alice", name: null } }] };
    mockApi(routes(() => json(200, ++n === 1 ? waiting : applying), 302));
    renderApp("/incidents/302");
    await settle(); await settle();
    const first = block()!;
    expect(first).toHaveClass("nj-block--needs");
    await settle(61_000); await settle();
    expect(block()).toBe(first);
    expect(first).toHaveClass("nj-block--working");
    expect(first).not.toHaveClass("nj-block--needs");
    expect(first).toHaveTextContent("Applying the fix");
  });
});

describe("after a decision the page follows it", () => {
  afterEach(() => vi.useRealTimers());
  const approve = async () => {
    // findBy and waitFor wait on timers the test has faked: the clock is moved by hand.
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    await settle(700);
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Approve and run it" }));
    await settle(); await settle();
  };
  const reads = (seen: { method: string; path: string }[]) => seen.filter((s) => s.method === "GET" && s.path === "/incidents/302").length;
  const stages = (stage: string) => ({ ...waiting, progress: { stage: stage as never, until: null }, remediations: [{ ...waiting.remediations[0]!, status: stage === "needs_you" ? "proposed" : "executing" }] });

  it("reads again every 2 seconds until the stage has left needs_you and applying, then once a minute", async () => {
    clock();
    let stage = "needs_you";
    const seen = mockApi(routes(() => json(200, stage === "needs_you" ? waiting : stages(stage)), 302, { "POST /remediations/501/decision": () => { stage = "applying"; return json(202, { status: "executing" }); } }));
    renderApp("/incidents/302");
    await settle(); await settle();
    await approve();
    const after = reads(seen);
    expect(after).toBeGreaterThanOrEqual(3); // the first read, the one at once, and the first of the 2-second reads
    await settle(2000);
    expect(reads(seen)).toBeGreaterThan(after);
    stage = "checking";
    await settle(2000); await settle(2000);
    const done = reads(seen);
    await settle(10_000);
    expect(reads(seen)).toBe(done);
    expect(block()).toHaveTextContent("Checking the fix");
    await settle(60_000);
    expect(reads(seen)).toBe(done + 1);
  });
  it("gives up after 3 minutes, when the stage never leaves", async () => {
    clock();
    let stage = "needs_you";
    const seen = mockApi(routes(() => json(200, stage === "needs_you" ? waiting : stages(stage)), 302, { "POST /remediations/501/decision": () => { stage = "applying"; return json(202, { status: "executing" }); } }));
    renderApp("/incidents/302");
    await settle(); await settle();
    await approve();
    await settle(3 * 60_000);
    await settle(1000);
    const done = reads(seen);
    await settle(30_000);
    expect(reads(seen)).toBe(done);
  });
  it("the window ending while the dialog is open says so, and takes the button away", async () => {
    clock();
    mockApi(routes(() => json(200, waiting), 302));
    renderApp("/incidents/302");
    await settle(); await settle();
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    await settle();
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("button", { name: "Approve and run it" })).toBeInTheDocument();
    await settle(11 * 60_000 + 2000);
    expect(within(dialog).getByRole("alert")).toHaveTextContent("The approval window has passed. Nothing ran.");
    expect(within(dialog).queryByRole("button", { name: /Approve/ })).toBeNull();
    expect(within(dialog).getByRole("button", { name: "Close" })).toBeInTheDocument();
  });
});

describe("the contents are addresses the page can open", () => {
  const scrolled: Element[] = [];
  Element.prototype.scrollIntoView = function (this: Element) { scrolled.push(this); };

  it("opening a hash scrolls to its section once the data is there, and only once", async () => {
    scrolled.length = 0;
    await open(incident, "admin", "/incidents/112#remediation");
    expect(scrolled).toContain(document.getElementById("remediation"));
    const n = scrolled.length;
    await act(async () => { await queryClient.refetchQueries({ queryKey: ["incident", 112] }); });
    expect(scrolled).toHaveLength(n);
  });
  it("an entry is a navigation: Back goes entry by entry, and the path never changes", async () => {
    const { router } = await open();
    const toc = within(screen.getByRole("heading", { level: 2, name: "On this page" }).closest("section")!);
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await user.click(toc.getByRole("link", { name: /Fixes/ }));
    await user.click(toc.getByRole("link", { name: /What happened/ }));
    expect(router.state.location).toMatchObject({ pathname: "/incidents/112", hash: "#happened" });
    await act(async () => { await router.navigate(-1); });
    expect(router.state.location).toMatchObject({ pathname: "/incidents/112", hash: "#remediation" });
    await act(async () => { await router.navigate(-1); });
    expect(router.state.location).toMatchObject({ pathname: "/incidents/112", hash: "" });
  });
});
