import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { components } from "../api/schema";
import { NOW } from "../test/fixtures";
import { apiError, json, meOf, mockApi, renderApp } from "../test/harness";
import { fleetReal, hostOf } from "../test/hosts";
import { doneOf, gapDone } from "./hosts/done";
import { hostHeadline, hostLede } from "./Host";

type Detail = NonNullable<ReturnType<typeof hostOf>>;
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(NOW)); });
afterEach(() => { vi.useRealTimers(); });

const api = (answer: (id: string) => Response | Promise<Response> = (id) => { const d = hostOf(decodeURIComponent(id)); return d ? json(200, d) : apiError(404, "not_found", "no such host"); }) =>
  mockApi({
    "GET /auth/me": () => json(200, meOf()), "GET /incidents/open-count": () => json(200, { count: 0, capped: false }),
    ...Object.fromEntries(["node-b", "node-e", "vm-build", "vm-backup", "nope", "a%2Fb", "node-d"].map((id) => [`GET /hosts/${id}`, () => answer(id)])),
  });
const open = async (path: string) => { const r = renderApp(path); await screen.findByRole("heading", { level: 1 }); return r; };
const h1 = () => screen.getByRole("heading", { level: 1 });
const card = (id: string) => hostOf(id)!.host;

describe("the head", () => {
  it("says how much is left of how much, or since when it is silent, or that it never reported", () => {
    expect(hostHeadline(card("node-b"), Date.parse(NOW))).toBe("node-b has 154 Mi left of 1.8 Gi");
    expect(hostHeadline(card("vm-build"), Date.parse(NOW))).toMatch(/^vm-build has not reported since (today|Yesterday|Dec \d+|yesterday), \d\d:\d\d$/);
    expect(hostHeadline(card("node-e"), Date.parse(NOW))).toBe("node-e has never reported, Kubernetes knows it");
    expect(hostHeadline({ ...card("node-e"), k8s: null }, 0)).toBe("node-e has never reported");
    expect(hostHeadline({ ...card("node-e"), agent: card("node-b").agent }, 0)).toBe("node-e has a host agent that sends no snapshot");
  });
  it("the lede says what its pods may use and use, and MemoryPressure only on a Kubernetes node", () => {
    expect(hostLede(card("node-b"))).toBe("Its pods may use 1.7 Gi and use 1.6 Gi. Kubernetes reports MemoryPressure when less than 100 Mi of that is left, whatever the machine itself has free.");
    expect(hostLede(card("vm-backup"))).toBeUndefined();
    expect(hostLede({ ...card("node-b"), pods: null })).toMatch(/^Kubernetes did not say what its pods use\./);
    expect(hostLede(card("vm-build"))).toMatch(/^Its last report said 2\.9 Gi left of 4\.0 Gi\.$/);
  });
});

describe("what was done here", () => {
  const now = new Date(NOW);
  const a = (o: Partial<components["schemas"]["HostAction"]>): components["schemas"]["HostAction"] => ({ id: 1, host: "x", unit: "nginx.service", action: "restart", status: "succeeded", created_at: "2026-12-22T07:00:00Z", finished_at: "2026-12-22T07:00:09Z", exit_code: 0, ...o });
  const words = (o: Partial<components["schemas"]["HostAction"]>) => { const d = doneOf([a(o)], [], now)[0]!; return [d.kind, render(<p>{d.title}</p>).container.textContent, d.text]; };
  it("each status is said as the record has it, and one that is not known is said as it came", () => {
    expect(words({})).toEqual(["agent", "Restarted nginx.service", expect.stringMatching(/^Finished /)]);
    expect(words({ status: "failed", exit_code: 3 })[2]).toMatch(/^It failed, exit code 3\./);
    expect(words({ status: "failed", exit_code: null })[2]).toMatch(/^It failed\./);
    expect(words({ status: "refused", exit_code: null })[0]).toBe("alert");
    expect(words({ status: "refused" })[1]).toBe("The host agent refused the restart nginx.service");
    expect(words({ status: "mystery" })[2]).toBe("Status: mystery.");
    expect(words({ status: "pending", finished_at: null })[1]).toMatch(/waits for the host agent/);
  });
  it("a silence is an event with its length, and the newest come first", () => {
    const g = "2026-12-19T01:00:00.000Z → 2026-12-19T12:00:00.000Z (660 min)";
    expect(gapDone(g, now)).toMatchObject({ kind: "alert", title: "No report for 11 hours", time: "Dec 19" });
    expect(gapDone("something else", now)).toMatchObject({ title: "A silence", text: "something else", at: null });
    const order = doneOf([a({ id: 1, created_at: "2026-12-20T00:00:00Z" }), a({ id: 2, created_at: "2026-12-22T00:00:00Z" })], [g, "garbled"], now);
    expect(order.map((d) => d.time)).toEqual(["Today", "Dec 20", "Dec 19", "—"]);
  });
});

describe("the host page", () => {
  it("has the head, the week as a picture with its text, and the facts of the host", async () => {
    api();
    await open("/nodes/h/node-b");
    expect(h1()).toHaveTextContent("node-b has 154 Mi left of 1.8 Gi");
    expect(document.title).toBe("node-b · Nightjar");
    const week = screen.getByRole("group", { name: /^Lowest free memory of node-b in every six hours for seven days, between 154 Mi and 350 Mi\. No report in 2 of the 28 periods\./ });
    expect(week).toHaveAttribute("tabindex", "0");
    expect(week.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    // a dotted line at 100 Mi, with its words, on a Kubernetes node
    expect(week.querySelector(".nj-week__mark")).not.toBeNull();
    expect(within(week).getByText("under 100 Mi the host is critical")).toBeInTheDocument();
    // a gap that is wide enough has its words
    expect(within(week).queryAllByText("no report")).toHaveLength(0);
    // the same numbers, in a table
    const t = screen.getByRole("table", { name: "Lowest free memory of node-b, per six hours" });
    expect(within(t).getAllByRole("row")).toHaveLength(29);
    expect(within(t).getAllByText("no report")).toHaveLength(2);
    const pane = within(screen.getByRole("complementary", { name: "Details" }));
    expect(pane.getByText("Control plane")).toBeInTheDocument();
    expect(pane.getByText("Controller manager, API address")).toBeInTheDocument();
    expect(pane.getByRole("link", { name: "dev" })).toHaveAttribute("href", "/nodes/c/dev");
    expect(pane.getByText("0.42, 0.51, 0.60")).toBeInTheDocument();
    expect(pane.getByText("12 days")).toBeInTheDocument();
    expect(pane.getByText("76%, full in about 29 days")).toBeInTheDocument();
    expect(pane.getByText("version 5")).toBeInTheDocument();
    expect(pane.getByRole("heading", { name: "Changed in 24 hours" }).closest("section")).toHaveAttribute("id", "history");
    expect(pane.getByText("+143Mi")).toBeInTheDocument();
  });
  it("what uses the memory: the largest processes with where they run, then the services, on one scale", async () => {
    api();
    await open("/nodes/h/node-b");
    const s = screen.getByRole("heading", { name: "What uses the memory" }).closest("section")!;
    const lines = [...s.querySelectorAll(".nj-line")].map((l) => l.textContent);
    expect(lines[0]).toBe("kube-apiserverpod890 Mi");
    expect(lines).toHaveLength(9);
    const fills = [...s.querySelectorAll<HTMLElement>(".nj-line .nj-meter i")].map((i) => i.style.width);
    expect(fills[0]).toBe("100%");
    expect(fills[1]).toBe("23.6%");
    expect(s.querySelector(".nj-meter i")).toHaveClass("nj-hot");
    expect(s.querySelectorAll(".nj-meter i.nj-hot")).toHaveLength(1);
  });
  it.each([[0.4, "76%, full in less than a day"], [1.2, "76%, full in about 1 day"], [29, "76%, full in about 29 days"]])("the disk's forecast of %s days is said as '%s'", async (days, said) => {
    api((id) => { const d = hostOf(id)! as Detail; return json(200, { ...d, history: { ...d.history!, root_disk: { ...d.history!.root_disk!, days_to_full: days } } }); });
    await open("/nodes/h/node-b");
    expect(within(screen.getByRole("complementary", { name: "Details" })).getByText(said)).toBeInTheDocument();
  });
  it("the taints of a node stand in the pane, because they say why no pod lands there", async () => {
    api();
    await open("/nodes/h/node-b");
    expect(within(screen.getByRole("complementary", { name: "Details" })).getByText("node-role.kubernetes.io/control-plane:NoSchedule")).toBeInTheDocument();
  });
  it("a history shorter than 28 points has its dates under their own points, and 'Now' at the end", async () => {
    api((id) => { const d = hostOf(id)! as Detail; return json(200, { ...d, history: { ...d.history!, lowest: d.history!.lowest.slice(-12) } }); });
    await open("/nodes/h/node-b");
    const dates = [...document.querySelectorAll<HTMLElement>(".nj-weekdates > span")].map((s) => [s.textContent, s.style.left]);
    expect(dates.at(-1)).toEqual(["Now", "100%"]);
    expect(dates[0]![1]).toBe("0%");
    // 12 points: the tick at index 8 is 8/11 of the way
    expect(dates.some(([, l]) => l === "72.7273%")).toBe(true);
  });
  it("what was done here: the restarts with their outcome and the silences, in a list with its address", async () => {
    api();
    await open("/nodes/h/node-b");
    const s = screen.getByRole("heading", { name: "What happened here" }).closest("section")!;
    expect(s).toHaveAttribute("id", "actions");
    const items = [...s.querySelectorAll("ol.nj-events li")].map((li) => li.textContent);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatch(/^Today.*Read the journal of kubelet/);
    expect(items[1]).toMatch(/Dec 18.*No report for 11 hours/);
  });
  it("a standalone host has no dotted line, no pods, and says what it may restart", async () => {
    api();
    await open("/nodes/h/vm-backup");
    expect(h1()).toHaveTextContent("vm-backup has 1.2 Gi left of 2.0 Gi");
    expect(document.querySelector(".nj-week__mark")).toBeNull();
    expect(screen.queryByText(/MemoryPressure/)).toBeNull();
    const pane = within(screen.getByRole("complementary", { name: "Details" }));
    expect(pane.getByText("none, a machine on its own")).toBeInTheDocument();
    expect(pane.getByText("nginx.service, backup-agent.service")).toBeInTheDocument();
    expect(pane.queryByText("Pods")).toBeNull();
  });
  it("what happened here is the title, and the id stays", async () => {
    api();
    await open("/nodes/h/node-b");
    expect(screen.getByRole("heading", { name: "What happened here" }).closest("section")).toHaveAttribute("id", "actions");
  });
  it("a host that never reported, Kubernetes knows it: no week, one sentence, and no figure invented", async () => {
    api();
    await open("/nodes/h/node-e");
    expect(h1()).toHaveTextContent("node-e has never reported, Kubernetes knows it");
    expect(screen.getByText("No history yet: a point is kept every 5 minutes for 7 days once the host reports.")).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: /Lowest free memory/ })).toBeNull();
    expect(screen.queryByRole("heading", { name: "What uses the memory" })).toBeNull();
    const pane = within(screen.getByRole("complementary", { name: "Details" }));
    expect(pane.getAllByText("no report").length).toBeGreaterThanOrEqual(4);
  });
  it("a host that has gone quiet says since when, and its history says what it has", async () => {
    api();
    await open("/nodes/h/vm-build");
    expect(h1().textContent).toMatch(/^vm-build has not reported since /);
    expect(screen.getByText(/^Its last report said 2\.9 Gi left of 4\.0 Gi\.$/)).toBeInTheDocument();
  });
  it("a history that could not be read is said, and the rest of the page stays", async () => {
    api((id) => json(200, { ...hostOf(id)!, history: null }));
    await open("/nodes/h/node-b");
    expect(screen.getByText("The history of this host could not be read.")).toBeInTheDocument();
    expect(screen.getByText("The history could not be read.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "What uses the memory" })).toBeInTheDocument();
  });
  it("a week with no report at all is not 'no history'", async () => {
    api((id) => { const d = hostOf(id)! as Detail; return json(200, { ...d, history: { ...d.history!, lowest: d.history!.lowest.map((b) => ({ ...b, mi: null })) } }); });
    await open("/nodes/h/node-b");
    expect(screen.getByText("Nothing was reported in the last seven days.")).toBeInTheDocument();
  });
  it("an unknown host is a 404 with the sleeping bird and the way back", async () => {
    const seen = api();
    await open("/nodes/h/nope");
    expect(h1()).toHaveTextContent("There is no host called nope.");
    expect(screen.getByRole("link", { name: "Back to the hosts" })).toHaveAttribute("href", "/nodes");
    expect(document.querySelector(".nj-perch--lone .nj-perch__bird")).not.toBeNull();
    expect(seen.map((s) => s.path)).toContain("/hosts/nope");
  });
  it("an id with a slash in it is asked for encoded, and the page names it as it is", async () => {
    const seen = api();
    renderApp("/nodes/h/a%2Fb");
    await waitFor(() => expect(seen.map((s) => s.path)).toContain("/hosts/a%2Fb"));
    expect(await screen.findByRole("heading", { level: 1, name: "There is no host called a/b." })).toBeInTheDocument();
  });
  it("a real shape: one k3s server and two agents", async () => {
    mockApi({
      "GET /auth/me": () => json(200, meOf()), "GET /incidents/open-count": () => json(200, { count: 0, capped: false }),
      "GET /hosts/node-a": () => json(200, hostOf("node-a", fleetReal)),
    });
    await open("/nodes/h/node-a");
    expect(h1()).toHaveTextContent("node-a has 640 Mi left of 1.8 Gi");
    expect(within(screen.getByRole("complementary", { name: "Details" })).queryByText(/^Holds/)).toBeNull();
  });
});

describe("the week from the keyboard", () => {
  it("is one tab stop; the arrow keys read it point by point, Home and End go to the ends, leaving clears it", async () => {
    api();
    await open("/nodes/h/node-b");
    const week = screen.getByRole("group", { name: /Lowest free memory/ });
    await userEvent.tab();
    // the first tab stops of the page are the rail; go to the week directly
    week.focus();
    const say = () => document.querySelector(".nj-week__read")?.textContent;
    await waitFor(() => expect(say()).toMatch(/154 Mi left at the lowest$/));
    await userEvent.keyboard("{ArrowLeft}");
    expect(say()).toMatch(/Until .*: .*Mi left at the lowest$/);
    expect(say()).not.toMatch(/154 Mi/);
    await userEvent.keyboard("{Home}");
    expect(say()).toMatch(/^Until Dec 15/);
    await userEvent.keyboard("{End}{ArrowRight}");
    expect(say()).toMatch(/154 Mi/);
    // a point with no report says so
    await userEvent.keyboard("{Home}" + "{ArrowRight}".repeat(17));
    expect(say()).toMatch(/: no report$/);
    expect(screen.getAllByRole("status").some((s) => /no report$/.test(s.textContent ?? ""))).toBe(true);
    await act(async () => week.blur());
    expect(say()).toBeUndefined();
  });
});
