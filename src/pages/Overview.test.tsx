import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { apiError, json } from "../test/harness";
import { overview } from "../test/fixtures";
import { drawnOpen, overviewEmpty, overviewReal, realOpen, realResolved } from "../test/overviews";
import { asleep, mount, readerInJakarta, sentence } from "../test/overview";

readerInJakarta();

describe("the opening sentence", () => {
  it("counts the open incidents and the ones that wait, and the bird is awake", async () => {
    await mount();
    expect(sentence()).toBe("Three incidents are open. One is waiting for you.");
    expect(asleep()).toBe(false);
  });
  it("nothing open is all quiet, and the bird sleeps", async () => {
    await mount({ overview: overviewReal, open: realOpen, resolved: realResolved });
    expect(sentence()).toBe("All quiet. Nothing is open.");
    expect(asleep()).toBe(true);
  });
  it("while the open list loads there is a placeholder and never a sentence, and the bird is awake", async () => {
    await mount({ open: () => new Promise<Response>(() => {}) }, "/", false);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Loading the open incidents");
    expect(screen.queryByText(/All quiet|incidents? (is|are) open/)).toBeNull();
    expect(asleep()).toBe(false);
  });
  it("an open list that could not be read says so with the reason, offers Try again, and never says all quiet", async () => {
    let n = 0;
    const { seen } = await mount({ open: () => (n++ === 0 ? apiError(503, "unavailable", "store down") : json(200, drawnOpen)) });
    await waitFor(() => expect(sentence()).toBe("The open incidents could not be read."));
    expect(screen.getByText("The agent is running but could not read this. Try again in a minute.")).toBeInTheDocument();
    expect(asleep()).toBe(false);
    expect(screen.queryByText(/All quiet/)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(sentence()).toBe("Three incidents are open. One is waiting for you."));
    expect(seen.filter((s) => s.path === "/incidents").length).toBeGreaterThan(2);
  });
  it("only counts the rows whose proposal is still open for approval", async () => {
    const past = { ...drawnOpen, items: drawnOpen.items.map((r) => (r.progress.stage === "needs_you" ? { ...r, progress: { ...r.progress, until: "2026-12-22T08:59:00Z" } } : r)) };
    await mount({ open: past });
    expect(sentence()).toBe("Three incidents are open.");
    expect(screen.queryByText("Needs your approval")).toBeNull();
  });
  it("does not ask for the rows that wait when the open list holds them all", async () => {
    const asked: URLSearchParams[] = [];
    await mount({ asked });
    await screen.findByText("Needs your approval");
    expect(asked.some((q) => q.get("state") === "needs_you")).toBe(false);
  });
  it("asks for them when the open list is shorter than its total, and counts them from that answer", async () => {
    const asked: URLSearchParams[] = [];
    await mount({ asked, open: { ...drawnOpen, items: drawnOpen.items.slice(0, 1), total: 12, has_more: true } });
    await screen.findByText("Needs your approval");
    expect(asked.some((q) => q.get("state") === "needs_you")).toBe(true);
    expect(sentence()).toBe("12 incidents are open. One is waiting for you.");
  });
});

describe("under the branch", () => {
  it("names the window's peak, with the first day and today at the two ends and the legend between", async () => {
    await mount();
    const foot = document.querySelector(".nj-scene__foot")!;
    expect(foot).toHaveClass("nj-scene__foot--ends");
    expect(within(foot as HTMLElement).getByText("Dec 9: 14 incidents, the most in a day")).toBeInTheDocument();
    expect(foot.firstElementChild).toHaveTextContent("Nov 22");
    expect(foot.lastElementChild).toHaveTextContent("Today");
    const legend = [...foot.querySelectorAll(".nj-legend li")].map((l) => l.textContent);
    expect(legend).toEqual([expect.stringMatching(/^critical \d+$/), expect.stringMatching(/^warning \d+$/), expect.stringMatching(/^lower \d+$/)]);
    const sum = legend.reduce((n, l) => n + Number(l!.split(" ")[1]), 0);
    expect(sum).toBe(overview.total);
  });
  it("is left out when no day had more than one incident, and says so when there is none", async () => {
    const flat = { ...overview, series: overview.series.map((p) => ({ ...p, count: Math.min(1, p.count), critical: Math.min(1, p.critical), warning: 0, lower: 0 })) };
    await mount({ overview: flat });
    expect(document.querySelector(".nj-scene__note")).toBeNull();
  });
  it("a window without an alert says so in its own length", async () => {
    await mount({ overview: overviewEmpty, open: realOpen, resolved: realResolved });
    expect(screen.getByText("No alert in these 30 days")).toBeInTheDocument();
    expect(document.querySelector(".nj-legend")).toBeNull();
  });
  it("the legend counts the window by class and leaves out a class with none", async () => {
    await mount({ overview: overviewReal, open: realOpen, resolved: realResolved });
    expect([...document.querySelectorAll(".nj-legend li")].map((l) => l.textContent)).toEqual(["critical 49", "warning 1"]);
  });
});

describe("the columns", () => {
  it("a column is named by its day and leads to the list of that day; a column without incidents leads nowhere", async () => {
    await mount();
    const link = screen.getByRole("link", { name: "Dec 9, 14 incidents" });
    expect(link).toHaveAttribute("href", "/incidents?from=2026-12-09&to=2026-12-09");
    expect(screen.getByRole("link", { name: "Nov 22, 2 incidents" })).toHaveAttribute("href", "/incidents?from=2026-11-22&to=2026-11-22");
    const group = screen.getByRole("group", { name: /^Incidents per day from November 22 to December 22\. The most was 14 on December 9\.$/ });
    expect(within(group).getAllByRole("link")).toHaveLength(overview.series.filter((p) => p.count > 0).length);
  });
  it("its tip says the day, the count and the classes with some", async () => {
    await mount();
    await userEvent.hover(screen.getByRole("link", { name: "Dec 9, 14 incidents" }));
    const tip = await screen.findByRole("tooltip");
    expect(tip).toHaveTextContent(/^Dec 9: 14 incidents\d+ critical, \d+ warning, \d+ lower$/);
  });
  it("a day with one incident is singular, and a class with none is not listed", async () => {
    await mount({ overview: overviewReal, open: realOpen, resolved: realResolved });
    await userEvent.hover(screen.getByRole("link", { name: "Dec 7, 1 incident" }));
    expect(await screen.findByRole("tooltip")).toHaveTextContent(/^Dec 7: 1 incident1 warning$/);
  });
  it("hours are the reader's own, and an hour leads to its day", async () => {
    const hours = { ...overview, range: "24h" as const, bucket: "hour" as const, series: [3, 0, 1].map((count, i) => ({ ...overview.series[0]!, at: `2026-12-22T0${i}:00:00Z`, count, critical: count, warning: 0, lower: 0 })) };
    await mount({ overview: hours }, "/?range=24h");
    expect(await screen.findByRole("link", { name: "07:00, 3 incidents" })).toHaveAttribute("href", "/incidents?from=2026-12-22&to=2026-12-22");
    const foot = document.querySelector(".nj-scene__foot")!;
    expect(foot.lastElementChild).toHaveTextContent("Now");
    expect(foot).toHaveTextContent("07:00: 3 incidents, the most in an hour");
  });
  it("is a picture with one name when no column leads anywhere", async () => {
    await mount({ overview: overviewEmpty, open: realOpen, resolved: realResolved });
    expect(screen.getByRole("img", { name: /^Incidents per day from November 23 to December 22\.$/ })).toBeInTheDocument();
  });
});

describe("the range", () => {
  it("is three links, the default is the bare path, and the current one is marked", async () => {
    await mount({}, "/?range=7d");
    const nav = screen.getByRole("group", { name: "Time range" });
    expect(within(nav).getByRole("link", { name: "24h" })).toHaveAttribute("href", "/?range=24h");
    expect(within(nav).getByRole("link", { name: "30d" })).toHaveAttribute("href", "/");
    expect(within(nav).getAllByRole("link").filter((a) => a.getAttribute("aria-current") === "true").map((a) => a.textContent)).toEqual(["7d"]);
  });
  it("?range=90d is not a range: it asks for 30d, with the reader's zone", async () => {
    const asked: URLSearchParams[] = [];
    await mount({ asked }, "/?range=90d");
    const o = asked.find((q) => q.has("range"))!;
    expect(o.get("range")).toBe("30d");
    expect(o.get("tz")).toBe("Asia/Jakarta");
    expect(screen.getByRole("link", { name: "30d" })).toHaveAttribute("aria-current", "true");
  });
  it("choosing a range asks for it", async () => {
    const asked: URLSearchParams[] = [];
    await mount({ asked });
    await userEvent.click(screen.getByRole("link", { name: "7d" }));
    await waitFor(() => expect(asked.filter((q) => q.has("range")).map((q) => q.get("range"))).toEqual(["30d", "7d"]));
  });
});

describe("nothing at all", () => {
  it("is the night: all quiet, the sleeping bird and one sentence, with no strip of dashes", async () => {
    await mount({ overview: overviewEmpty, open: realOpen, resolved: realOpen });
    expect(sentence()).toBe("All quiet. Nothing is open.");
    expect(screen.getByText("The agent posts here once it has investigated its first alert.")).toBeInTheDocument();
    expect(asleep()).toBe(true);
    expect(document.querySelector(".nj-strip")).toBeNull();
    expect(document.querySelector(".nj-page")).toBeNull();
  });
  it("but not while the resolved list that proves 'ever' is still on its way", async () => {
    await mount({ overview: overviewEmpty, open: realOpen, resolved: () => new Promise<Response>(() => {}) });
    expect(document.querySelector(".nj-strip")).toBeNull();
    expect(sentence()).toBe("All quiet. Nothing is open.");
  });
});
