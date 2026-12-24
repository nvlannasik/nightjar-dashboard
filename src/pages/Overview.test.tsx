import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "../api/queryClient";
import type { components } from "../api/schema";
import { bucket, incidents, NOW, overview, openCount } from "../test/fixtures";
import { apiError, json, meOf, mockApi, renderApp } from "../test/harness";

type O = components["schemas"]["Overview"];
const TZ = process.env.TZ;

// The reader is in WIB: hour labels are theirs, day labels are UTC dates.
beforeAll(() => { process.env.TZ = "Asia/Jakarta"; });
afterAll(() => { if (TZ === undefined) delete process.env.TZ; else process.env.TZ = TZ; });
// Only the clock: "2h ago" is read against NOW, and timers stay real for the queries.
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(NOW)); });
afterEach(() => vi.useRealTimers());

const open = (o: O) => o.total - o.resolved;
const api = (o: O = overview, extra: Record<string, () => Response> = {}) =>
  mockApi({
    "GET /auth/me": () => json(200, meOf()),
    "GET /overview": () => json(200, o),
    "GET /incidents": () => json(200, incidents),
    "GET /incidents/open-count": () => json(200, openCount),
    ...extra,
  });
const page = async (o?: O, path = "/") => { const seen = api(o); renderApp(path); await screen.findByText("incidents investigated"); return seen; };
const tile = (label: string) => screen.getByText(label, { selector: ".lbl" }).closest<HTMLElement>(".stat")!;

describe("the shelf", () => {
  it("leads with Open, which links to the unresolved list and says how many", async () => {
    await page();
    const link = screen.getByRole("link", { name: `Open — see the ${open(overview)} incidents still firing` });
    expect(link).toHaveAttribute("href", "/incidents?resolved=false");
    expect(tile("Open")).toHaveAttribute("data-lead");
    expect(tile("Open")).toHaveAttribute("data-tone", "critical");
    expect(tile("Open")).toHaveTextContent(`${open(overview)}of ${overview.total} investigated`);
    expect(document.querySelectorAll(".stats:not(.pair) .stat")[0]).toBe(tile("Open"));
  });
  it("Open is not toned when nothing is open", async () => {
    await page({ ...overview, resolved: overview.total });
    expect(tile("Open")).not.toHaveAttribute("data-tone");
  });
  it("Resolved links to the resolved list", async () => {
    await page();
    expect(screen.getByRole("link", { name: `Resolved — see the ${overview.resolved} incidents that closed` })).toHaveAttribute("href", "/incidents?resolved=true");
    expect(tile("Resolved")).toHaveTextContent(`94%${overview.resolved} of ${overview.total}`);
  });
  it("Remediation verified is recovered over the checks that reached a verdict; a pending check is in neither", async () => {
    await page({ ...overview, verdicts: { recovered: 3, unchanged: 5, worse: 0, inconclusive: 2, pending: 40 }, remediations: { succeeded: 9, failed: 1 } });
    expect(tile("Remediation verified")).toHaveTextContent("30%3 of 10 recovered · 9 of 10 calls succeeded");
    expect(tile("Remediation verified")).not.toHaveAttribute("data-tone");
  });
  it("a remediation that left things worse tones the tile, and nothing verified is a dash", async () => {
    await page({ ...overview, verdicts: { recovered: 0, unchanged: 0, worse: 1, inconclusive: 0, pending: 0 } });
    expect(tile("Remediation verified")).toHaveAttribute("data-tone", "critical");
    expect(tile("Remediation verified")).toHaveTextContent("0%");
  });
  it("no verdict yet reads as a dash, not 0%", async () => {
    await page({ ...overview, verdicts: { recovered: 0, unchanged: 0, worse: 0, inconclusive: 0, pending: 3 } });
    expect(tile("Remediation verified")).toHaveTextContent("—0 of 0 recovered");
  });
  it("mttr_ms null shows a dash and no delta", async () => {
    await page({ ...overview, mttr_ms: null });
    expect(tile("Mean time to resolve")).toHaveTextContent("—fired to resolved");
    expect(tile("Mean time to resolve").querySelector(".delta")).toBeNull();
  });
  it("a time to resolve shows its duration and how it moved: shorter is good news", async () => {
    await page();
    const t = tile("Mean time to resolve");
    expect(t).toHaveTextContent("47m");
    // The API measures it from the alert's start now, and the line says so.
    expect(t).toHaveTextContent(`fired to resolved · ${overview.resolved} resolved`);
    expect(t.querySelector(".delta")).toHaveAttribute("data-dir", "down");
    expect(t.querySelector(".delta")).toHaveAttribute("data-tone", "ok");
    expect(t.querySelector(".delta")).toHaveTextContent("15mvs prev 30d");
  });
  it("Open's delta reads against the previous window: fewer is good", async () => {
    await page();
    expect(tile("Open").querySelector(".delta")).toHaveAttribute("data-tone", "ok");
    expect(tile("Open").querySelector(".delta")).toHaveTextContent("2vs prev 30d");
  });
  it("no delta is drawn against an empty previous window", async () => {
    await page({ ...overview, previous: { total: 0, open: 0, mttr_ms: null, feedback_total: 0 } });
    expect(document.querySelector(".delta")).toBeNull();
  });
});

describe("the outcomes panel", () => {
  it("severity rows link to the list filtered to them, unknown included", async () => {
    await page();
    for (const s of ["critical", "warning", "medium", "low", "unknown"]) {
      const n = overview.severity.find((x) => x.severity === s)!.count;
      expect(screen.getByRole("link", { name: `${s}: ${n} incidents` })).toHaveAttribute("href", `/incidents?severity=${s}`);
    }
  });
  it("a severity from Alertmanager is encoded, and never reaches an attribute as markup", async () => {
    await page({ ...overview, severity: [{ severity: "a&b=c", count: 2 }] });
    expect(screen.getByRole("link", { name: "a&b=c: 2 incidents" })).toHaveAttribute("href", "/incidents?severity=a%26b%3Dc");
  });
  it("Made it worse links only above zero", async () => {
    await page({ ...overview, verdicts: { ...overview.verdicts, worse: 0 } });
    expect(tile("Made it worse")).toHaveTextContent("0");
    expect(within(tile("Made it worse")).queryByRole("link")).toBeNull();
    expect(tile("Made it worse")).not.toHaveAttribute("data-tone");
  });
  it("and then names how many a remediation left worse", async () => {
    await page();
    expect(screen.getByRole("link", { name: "Made it worse — see the 1 incidents a remediation left worse" })).toHaveAttribute("href", "/incidents?verdict=worse");
    expect(tile("Made it worse")).toHaveAttribute("data-tone", "critical");
    expect(tile("Made it worse")).toHaveTextContent("12 not fixed · 2 unverified");
  });
  it("replies are counted against the previous window", async () => {
    await page();
    expect(tile("Replies")).toHaveTextContent("75 confirmed fixed");
    expect(tile("Replies").querySelector(".delta")).toHaveAttribute("data-tone", "ok");
  });
  it("an empty window draws no ring and says so", async () => {
    await page({ ...overview, total: 0, resolved: 0, severity: [], series: [], recurring: [] });
    expect(screen.getAllByText("no data yet").length).toBeGreaterThan(0);
    expect(screen.getByText("Nothing has recurred.")).toBeInTheDocument();
  });
});

describe("the range", () => {
  it("is three links, the default is the bare path, and the current one is marked", async () => {
    await page(overview, "/?range=7d");
    const nav = screen.getByRole("navigation", { name: "Time range" });
    expect(within(nav).getByRole("link", { name: "24h" })).toHaveAttribute("href", "/?range=24h");
    expect(within(nav).getByRole("link", { name: "7d" })).toHaveAttribute("href", "/?range=7d");
    expect(within(nav).getByRole("link", { name: "30d" })).toHaveAttribute("href", "/");
    expect(within(nav).getAllByRole("link").filter((a) => a.getAttribute("aria-current") === "true")).toHaveLength(1);
    expect(within(nav).getByRole("link", { name: "7d" })).toHaveAttribute("aria-current", "true");
  });
  it("?range=90d is not a range: it shows 30 days, marks 30d, and asks for 30d", async () => {
    const asked: string[] = [];
    mockApi({
      "GET /auth/me": () => json(200, meOf()),
      "GET /overview": (r) => { asked.push(new URL(r.url).searchParams.get("range") ?? ""); return json(200, overview); },
      "GET /incidents": () => json(200, incidents),
    });
    renderApp("/?range=90d");
    await screen.findByText("incidents investigated");
    expect(screen.getByText("What the agent investigated in the last 30 days, and how it went.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "30d" })).toHaveAttribute("aria-current", "true");
    expect(asked).toEqual(["30d"]);
  });
  it("choosing a range asks for it and renames the window", async () => {
    const asked: string[] = [];
    mockApi({
      "GET /auth/me": () => json(200, meOf()),
      "GET /overview": (r) => { const q = new URL(r.url).searchParams.get("range")!; asked.push(q); return json(200, { ...overview, range: q, bucket: q === "24h" ? "hour" : "day" }); },
      "GET /incidents": () => json(200, incidents),
    });
    renderApp("/");
    await screen.findByText("incidents investigated");
    await userEvent.click(screen.getByRole("link", { name: "7d" }));
    expect(await screen.findByText(/in the last 7 days/)).toBeInTheDocument();
    expect(asked).toEqual(["30d", "7d"]);
  });
  it("says it refreshes itself, while the last refresh of what it shows worked", async () => {
    await page();
    expect(screen.getByText("updates every 60s")).toBeInTheDocument();
  });
  it.each([["overview", "GET /overview", ["overview"]], ["recent incidents", "GET /incidents", ["incidents"]]])(
    "stops saying it when the %s could not be refreshed", async (_n, route, key) => {
      let ok = true;
      api(overview, { [route]: () => (ok ? json(200, route === "GET /overview" ? overview : incidents) : apiError(503, "unavailable", "down")) });
      renderApp("/");
      await screen.findByText("incidents investigated");
      await screen.findByRole("link", { name: "KubernetesContainerOomKiller" });
      expect(screen.getByText("updates every 60s")).toBeInTheDocument();
      ok = false;
      void queryClient.refetchQueries({ queryKey: key });
      await screen.findByText(/Could not refresh/);
      expect(screen.queryByText("updates every 60s")).toBeNull();
    });
});

describe("the chart", () => {
  it("states the window, the count and the unit", async () => {
    await page();
    expect(screen.getByText("Last 30 days · per day")).toBeInTheDocument();
    expect(document.querySelector(".chart-head .figure b")).toHaveTextContent(String(overview.total));
  });
  it("day labels are UTC dates, whatever the reader's zone", async () => {
    await page();
    const name = screen.getByRole("img", { name: /^incidents per day:/ }).getAttribute("aria-label")!;
    expect(name).toContain("Nov 22 2, Nov 23 0");
    expect(name).toMatch(/Dec 22 1$/);
  });
  it("hour labels are the reader's own hours", async () => {
    const hours = Array.from({ length: 24 }, (_, i) => bucket(new Date(Date.UTC(2026, 11, 21, 10 + i)).toISOString(), i === 3 ? 4 : 0));
    await page({ ...overview, range: "24h", bucket: "hour", series: hours });
    const name = screen.getByRole("img", { name: /^incidents per hour:/ }).getAttribute("aria-label")!;
    // 10:00Z is 17:00 in Jakarta
    expect(name).toContain("17:00 0, 18:00 0, 19:00 0, 20:00 4");
    expect(screen.getByText("Last 24 hours · per hour")).toBeInTheDocument();
  });
});

describe("tokens", () => {
  it("the total is the priced lines only, and says so", async () => {
    await page();
    expect(screen.getByText(/\$21\.37 on priced backends/)).toBeInTheDocument();
  });
  it("with no priced backend there is no total", async () => {
    const unpriced = { ...overview.tokens, by_backend: overview.tokens.by_backend.map((l) => ({ ...l, cost_usd: null })) };
    await page({ ...overview, tokens: unpriced });
    expect(screen.queryByText(/priced backends/)).toBeNull();
  });
  it("the headline is compact over the exact count and the calls", async () => {
    await page();
    const total = overview.tokens.input + overview.tokens.output;
    expect(screen.getByText("16.6M")).toBeInTheDocument();
    expect(screen.getByText(`${total.toLocaleString("en-US")} tokens over 606 calls`)).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /^tokens by direction: Input 16M · 96%, Output 601k · 4%$/ })).toBeInTheDocument();
  });
  it("per backend and model: null cost reads not priced, a line without tokens not reported", async () => {
    await page();
    const row = (backend: string) => screen.getByRole("cell", { name: backend }).closest("tr")!;
    expect(within(row("heavy-a")).getByText("$21.37")).toBeInTheDocument();
    expect(within(row("light-b")).getByText("not priced")).toBeInTheDocument();
    expect(within(row("light-c")).getByText("not reported")).toBeInTheDocument();
    expect(within(row("heavy-a")).getByText("large-1")).toHaveAttribute("translate", "no");
  });
  it("no calls: the panel says so and there is no backend table", async () => {
    await page({ ...overview, tokens: { calls: 0, input: 0, output: 0, cache_read: 0, cache_creation: 0, by_backend: [] } });
    expect(screen.getByText("No LLM calls recorded in this window.")).toBeInTheDocument();
    expect(screen.queryByText("Token usage by backend")).toBeNull();
  });
});

describe("most recurring", () => {
  it("a name leads to the list filtered to it, with where and when under it and the count at the end", async () => {
    await page({ ...overview, recurring: [{ alertname: "Kube&Crash", namespace: "prod", count: 23, last_seen: "2026-12-22T06:00:00Z" }, { alertname: "NodeDown", namespace: null, count: 2, last_seen: "2026-12-20T09:00:00Z" }] });
    const link = screen.getByRole("link", { name: "Kube&Crash" });
    expect(link).toHaveAttribute("href", "/incidents?alertname=Kube%26Crash&namespace=prod");
    const item = link.closest("li")!;
    expect(item).toHaveTextContent("prod · 3h ago×23 times");
    // No namespace, no namespace filter.
    expect(screen.getByRole("link", { name: "NodeDown" })).toHaveAttribute("href", "/incidents?alertname=NodeDown");
    expect(screen.getByText("NodeDown").closest("li")).toHaveTextContent("— · 2d ago×2 times");
  });
  it("an alert name offers breaks at its humps", async () => {
    await page();
    expect(within(document.querySelector<HTMLElement>(".rank")!).getByRole("link", { name: "PodCrashLooping" }).querySelectorAll("wbr")).toHaveLength(2);
  });
});

describe("recent incidents", () => {
  it("is page 1 of the unfiltered list, and shares that cache entry with /incidents", async () => {
    const asked: string[] = [];
    mockApi({
      "GET /auth/me": () => json(200, meOf()),
      "GET /overview": () => json(200, overview),
      "GET /incidents": (r) => { asked.push(new URL(r.url).search); return json(200, incidents); },
    });
    renderApp("/");
    await screen.findByRole("link", { name: "KubernetesContainerOomKiller" });
    expect(asked).toEqual(["?page=1"]);
    expect(queryClient.getQueryData(["incidents", { page: 1 }])).toEqual(incidents);
    expect(screen.getByRole("link", { name: "All incidents →" })).toHaveAttribute("href", "/incidents");
  });
  it("a row is a link to its incident, with its state and severity as words", async () => {
    await page();
    const link = await screen.findByRole("link", { name: "KubernetesContainerOomKiller" });
    const row = link.closest("tr")!;
    expect(link).toHaveAttribute("href", "/incidents/112");
    expect(within(row).getByText("critical")).toBeInTheDocument();
    expect(within(row).getByText("firing")).toBeInTheDocument();
    expect(row).toHaveAttribute("data-tone", "critical");
    expect(within(row).getByText("40m ago")).toBeInTheDocument();
  });
  it("no incidents is a sentence with a next step", async () => {
    mockApi({
      "GET /auth/me": () => json(200, meOf()),
      "GET /overview": () => json(200, overview),
      "GET /incidents": () => json(200, { ...incidents, items: [], total: 0, has_more: false }),
    });
    renderApp("/");
    expect(await screen.findByText("No incidents yet.")).toBeInTheDocument();
    expect(screen.getByText("The agent posts here once it has investigated its first alert.")).toBeInTheDocument();
  });
});

describe("when the read fails", () => {
  it("a 503 says it could not load and offers a retry, never zeros", async () => {
    mockApi({
      "GET /auth/me": () => json(200, meOf()),
      "GET /overview": () => apiError(503, "unavailable", "store down"),
      "GET /incidents": () => json(200, incidents),
    });
    renderApp("/");
    expect(await screen.findByText("Could not load this.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Overview" })).toBeInTheDocument();
    expect(screen.queryByText("incidents investigated")).toBeNull();
  });
  it("a refetch that fails keeps the figures under a note", async () => {
    let calls = 0;
    mockApi({
      "GET /auth/me": () => json(200, meOf()),
      "GET /overview": () => (++calls === 1 ? json(200, overview) : apiError(503, "unavailable", "store down")),
      "GET /incidents": () => json(200, incidents),
    });
    renderApp("/");
    await screen.findByText("incidents investigated");
    await act(() => queryClient.refetchQueries({ queryKey: ["overview"] }));
    await waitFor(() => expect(screen.getByRole("status").closest("p")).toHaveTextContent(/Could not refresh\. Showing data from/));
    expect(screen.getByText("incidents investigated")).toBeInTheDocument();
    expect(tile("Open")).toHaveTextContent(String(open(overview)));
  });
});
