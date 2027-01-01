import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { overview } from "../test/fixtures";
import { drawnResolved } from "../test/overviews";
import { mount, quiet, readerInJakarta } from "../test/overview";

readerInJakarta();
const section = (name: string) => screen.getByRole("heading", { level: 2, name }).closest("section")!;
const lines = (name: string) => [...section(name).querySelectorAll<HTMLElement>(".nj-line")];

describe("what keeps coming back", () => {
  it("is the alerts that fired at least twice, five at most, the most often first, each a link to its own list", async () => {
    await mount();
    const rows = lines("What keeps coming back");
    expect(rows).toHaveLength(5);
    expect(rows[0]).toHaveAttribute("href", "/incidents?alertname=PodCrashLooping&namespace=shop");
    expect(rows[0]).toHaveTextContent("Pod crash looping in shopPodCrashLooping, shop12");
    expect(rows[0]).toHaveTextContent("2h ago");
    expect(rows.map((r) => r.textContent)).not.toEqual(expect.arrayContaining([expect.stringMatching(/AppUnhandledRouteError/)]));
  });
  it("a bar on one scale: the most often is the longest, and none is empty", async () => {
    await mount();
    const w = lines("What keeps coming back").map((r) => parseFloat(r.querySelector<HTMLElement>(".nj-bar-mark")!.style.width));
    expect(w[0]).toBeGreaterThan(w[1]!);
    expect(w[1]).toBeGreaterThan(w[4]!);
    expect(Math.min(...w)).toBeGreaterThan(0);
  });
  it("no namespace is no namespace filter, and a name is encoded into the address", async () => {
    await mount({ overview: { ...overview, recurring: [{ alertname: "Kube&Crash", namespace: null, count: 3, last_seen: "2026-12-22T06:00:00Z" }] } });
    expect(lines("What keeps coming back")[0]).toHaveAttribute("href", "/incidents?alertname=Kube%26Crash");
  });
  it.each([
    ["every alert fired once", { ...overview, recurring: overview.recurring.map((r) => ({ ...r, count: 1 })) }, "Every alert in these 30 days fired once."],
    ["no alert fired", { ...overview, total: 0, resolved: 0, recurring: [] }, "No alert fired in these 30 days."],
  ])("says so when %s", async (_n, o, words) => {
    await mount({ overview: o });
    expect(within(section("What keeps coming back")).getByText(words)).toBeInTheDocument();
  });
});

describe("recently resolved", () => {
  it("is the five newest with how each ended, how long ago, and the way to all of them", async () => {
    await mount();
    const rows = lines("Recently resolved");
    expect(rows).toHaveLength(5);
    expect(rows[0]).toHaveAttribute("href", "/incidents/190");
    expect(rows[0]).toHaveTextContent("High error rate in shopFixed by the agent");
    expect(rows[0]).toHaveTextContent("19h ago");
    expect(rows[0]!.querySelector(".nj-state svg")).not.toBeNull();
    expect(rows[1]).toHaveTextContent("Resolved");
    expect(rows[2]).toHaveTextContent("Fixed by on-call");
    expect(within(section("Recently resolved")).getByRole("link", { name: "All incidents" })).toHaveAttribute("href", "/incidents");
  });
  it("none yet is a sentence", async () => {
    await mount({ resolved: { ...drawnResolved, items: [], total: 0, has_more: false } });
    expect(within(section("Recently resolved")).getByText("Nothing has been resolved yet.")).toBeInTheDocument();
  });
});

describe("what each model used", () => {
  it("keeps every column of the old table, a name for the table, and the priced total beside the title", async () => {
    await mount();
    const s = section("What each model used");
    expect(within(s).getByText("$21.37 on priced backends")).toBeInTheDocument();
    const table = within(s).getByRole("table", { name: "Tokens by backend and model" });
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Backend", "Model", "Calls", "Input", "Output", "Cache read", "Cost"]);
    const row = (backend: string) => within(table).getByRole("rowheader", { name: backend }).closest("tr")!;
    expect(within(row("heavy-a")).getByText("14,820,331")).toBeInTheDocument();
    expect(within(row("heavy-a")).getByText("9,120,440")).toBeInTheDocument();
    expect(within(row("heavy-a")).getByText("$21.37")).toBeInTheDocument();
    expect(within(row("heavy-a")).getByText("large-1")).toHaveAttribute("translate", "no");
  });
  it("an unpriced backend says not priced, one that reported no tokens says not reported, and never a 0", async () => {
    await mount();
    const row = (backend: string) => screen.getByRole("rowheader", { name: backend }).closest("tr")!;
    expect(within(row("light-b")).getByText("not priced")).toBeInTheDocument();
    // the counts of that backend are not 0 either: input, output, cache read and the cost each say it
    expect(within(row("light-c")).getAllByText("not reported")).toHaveLength(4);
    expect(row("light-c").textContent).not.toMatch(/\$0/);
  });
  it("with no priced backend there is no total, and with no call no section", async () => {
    await mount({ overview: { ...overview, tokens: { ...overview.tokens, by_backend: overview.tokens.by_backend.map((l) => ({ ...l, cost_usd: null })) } } });
    expect(screen.queryByText(/priced backends/)).toBeNull();
    expect(screen.getByRole("heading", { level: 2, name: "What each model used" })).toBeInTheDocument();
  });
  it("a window with no model call has no table", async () => {
    await mount({ overview: quiet(overview) });
    expect(screen.queryByRole("heading", { level: 2, name: "What each model used" })).toBeNull();
  });
});

describe("recently resolved with a headline", () => {
  it("names the alert under it, and nothing under a title that is the alert's words", async () => {
    await mount({ resolved: { ...drawnResolved, items: [{ ...drawnResolved.items[0]!, headline: "Orders fail <now>" }, drawnResolved.items[1]!] } });
    const [a, b] = [...section("Recently resolved").querySelectorAll<HTMLElement>(".nj-line")];
    expect(a).toHaveTextContent("Orders fail <now>HighErrorRate, shop");
    expect(b!.querySelector(".nj-line__grow .nj-muted")).toBeNull();
  });
});
