import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { queryClient } from "../api/queryClient";
import { incidentRows, incidents } from "../test/fixtures";
import { apiError, json, meOf, mockApi, renderApp } from "../test/harness";
import { api, gated, h1, open, pageOf, rowLinks, withRows } from "../test/list";
import { readerInJakarta } from "../test/overview";

readerInJakarta();

const refreshes = () => queryClient.getQueryCache().findAll({ queryKey: ["incidents"] }).flatMap((q) => q.observers.map((o) => o.options.refetchInterval));

describe("the list", () => {
  it("counts the incidents and how many are open, then shows ten rows, each a link to its page", async () => {
    api();
    await withRows("/incidents");
    expect(h1()).toBe("54 incidents, three of them open");
    expect(document.title).toBe("Incidents · Nightjar");
    expect(rowLinks()).toHaveLength(10);
    expect(rowLinks()[0]).toHaveAttribute("href", "/incidents/112");
    expect(within(screen.getByRole("heading", { level: 1 })).getByRole("status")).toHaveTextContent("54 incidents, three of them open");
  });
  it("is grouped by the reader's day of created_at: Today, Yesterday, then the day in words", async () => {
    api();
    await withRows("/incidents");
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(
      ["Today", "Yesterday", "Sunday, December 20", "Saturday, December 19", "Friday, December 18", "Wednesday, December 16", "Monday, December 14"]);
    const today = screen.getByRole("heading", { level: 2, name: "Today" }).closest("section")!;
    expect(within(today).getAllByRole("link")).toHaveLength(3);
  });
  it("a day of another year says the year", async () => {
    const old = { ...incidentRows[0]!, created_at: "2025-12-20T09:00:00Z", resolved_at: "2025-12-20T10:00:00Z" };
    api(() => json(200, pageOf({ items: [old], total: 1, has_more: false })));
    await withRows("/incidents");
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Saturday, December 20, 2025");
  });
  it("each row says how long it has been open or took, in words for a screen reader", async () => {
    api();
    await withRows("/incidents");
    expect(rowLinks()[0]).toHaveTextContent("open for 1h 5m");
    expect(rowLinks()[3]).toHaveTextContent("took 1h");
  });
  it("the second line has the cluster where there is more than one", async () => {
    api();
    await withRows("/incidents");
    expect(rowLinks()[0]).toHaveTextContent("KubernetesContainerOomKiller, shop, dev");
    cleanup();
    api(() => json(200, pageOf({ clusters: [] })));
    await withRows("/incidents");
    expect(rowLinks()[0]).toHaveTextContent(/KubernetesContainerOomKiller, shop(?!, dev)/);
  });
  it.each([
    ["/incidents?resolved=false", "Three incidents are open"],
    ["/incidents?resolved=true", "54 incidents are resolved"],
    ["/incidents?namespace=shop", "54 incidents match"],
    ["/incidents?q=etcd&severity=critical", "54 incidents match"],
  ])("says %s as %s", async (path, said) => {
    api((q) => json(200, pageOf({ total: q.get("state") === "open" ? 3 : 54 })));
    await withRows(path);
    expect(h1()).toBe(said);
  });
  it("one, none and 5,000+", async () => {
    api(() => json(200, pageOf({ items: incidentRows.slice(0, 1), total: 1, has_more: false })));
    await withRows("/incidents?namespace=shop");
    expect(h1()).toBe("One incident matches");
    expect(screen.getByText(/^Showing/)).toHaveTextContent("Showing 1 to 1 of 1 incident");
    cleanup();
    api(() => json(200, pageOf({ total: 5000, capped: true })));
    await withRows("/incidents?namespace=shop");
    expect(h1()).toBe("5,000+ incidents match");
    expect(screen.getByText(/^Showing/)).toHaveTextContent("Showing 1 to 10 of 5,000+ incidents");
    cleanup();
    api((q) => json(200, pageOf({ items: [], total: 0, has_more: false, ...(q.get("state") ? {} : {}) })));
    await open("/incidents?resolved=false");
    await waitFor(() => expect(h1()).toBe("Nothing is open"));
  });
  it("the sentence for an unread open count is the total alone, and says why", async () => {
    mockApi({ "GET /auth/me": () => json(200, meOf()), "GET /incidents": () => json(200, incidents), "GET /incidents/open-count": () => apiError(503, "unavailable", "down") });
    renderApp("/incidents");
    expect(await screen.findByText("54 incidents")).toBeInTheDocument();
    expect(screen.getByText("How many are open could not be read.")).toBeInTheDocument();
  });
  it("while the open count loads for the first time the sentence has only the total", async () => {
    mockApi({ "GET /auth/me": () => json(200, meOf()), "GET /incidents": () => json(200, incidents), "GET /incidents/open-count": () => new Promise<Response>(() => {}) });
    renderApp("/incidents");
    await screen.findByText("54 incidents");
    expect(screen.queryByText(/could not be read/)).toBeNull();
  });
  it("shows the state switch and, only with more than one cluster, the cluster switch", async () => {
    api();
    await withRows("/incidents");
    const sw = screen.getByRole("group", { name: "Cluster" });
    expect(within(sw).getAllByRole("link").map((a) => a.textContent)).toEqual(["All", "dev", "stg"]);
    expect(within(screen.getByRole("group", { name: "State" })).getAllByRole("link").map((a) => a.textContent)).toEqual(["Open", "Resolved", "All"]);
    cleanup();
    api(() => json(200, pageOf({ clusters: ["dev"] })));
    await withRows("/incidents");
    expect(screen.queryByRole("group", { name: "Cluster" })).toBeNull();
  });
  it("the switches keep every other filter and drop the page; All is the page's first view", async () => {
    api();
    await withRows("/incidents?namespace=shop&page=2");
    const state = screen.getByRole("group", { name: "State" });
    expect(within(state).getByRole("link", { name: "Resolved" })).toHaveAttribute("href", "/incidents?namespace=shop&resolved=true");
    expect(within(state).getByRole("link", { name: "All" })).toHaveAttribute("aria-current", "true");
    expect(within(screen.getByRole("group", { name: "Cluster" })).getByRole("link", { name: "stg" })).toHaveAttribute("href", "/incidents?namespace=shop&cluster=stg");
  });
  it("no rows on page 1 says what matched, offers no pager, and never claims a filter on an unfiltered list", async () => {
    api(() => json(200, pageOf({ items: [], total: 0, has_more: false })));
    await open("/incidents?namespace=nope");
    expect(await screen.findByText("No incident matches")).toBeInTheDocument();
    expect(screen.getByText("Widen the days, or take a filter away.")).toBeInTheDocument();
    expect(screen.queryByText(/^Showing/)).toBeNull();
    cleanup();
    await open("/incidents");
    expect(await screen.findByText("No incidents yet")).toBeInTheDocument();
    expect(screen.getByText("The agent posts here once it has investigated its first alert.")).toBeInTheDocument();
    expect(screen.queryByText(/Widen/)).toBeNull();
  });
  it("?page=999 says the range ended, with the total and a way back that keeps the filters", async () => {
    api(() => json(200, pageOf({ items: [], total: 12, has_more: false })));
    await open("/incidents?namespace=prod&page=999");
    expect(await screen.findByText("Nothing on page 999")).toBeInTheDocument();
    expect(screen.getByText(/matches 12 incidents/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to the first page" })).toHaveAttribute("href", "/incidents?namespace=prod");
    expect(screen.queryByText(/Widen the days/)).toBeNull();
  });
});

describe("asking the API", () => {
  it("sends the API's names: state, q, and the reader's own days as instants", async () => {
    const asked = api();
    await withRows("/incidents?from=2026-12-20&to=2026-12-20&resolved=false&severity=unknown&q=etcd&page=2");
    expect(Object.fromEntries(asked.at(-1)!)).toEqual({
      from: "2026-12-19T17:00:00Z", to: "2026-12-20T17:00:00Z", state: "open", severity: "unknown", q: "etcd", page: "2",
    });
  });
  it("unfiltered, it asks what the Overview asks, so the two share one cache entry", async () => {
    const asked = api();
    await withRows("/incidents");
    expect(Object.fromEntries(asked[0]!)).toEqual({ page: "1" });
  });
  it("a filter the API refuses is a load error, not an empty list, and the field stays", async () => {
    api(() => apiError(422, "invalid", "to is before from"));
    await open("/incidents?from=2026-12-20&to=2026-12-01");
    expect(await screen.findByRole("alert")).toHaveTextContent("The incidents could not be read");
    expect(screen.queryByText("No incident matches")).toBeNull();
    expect(screen.getByRole("combobox", { name: "Filter incidents" })).toBeInTheDocument();
  });
  it("page 1 refetches by itself, with any filter; a later page does not", async () => {
    api();
    for (const [path, live] of [["/incidents", true], ["/incidents?severity=critical", true], ["/incidents?verdict=worse", true],
      ["/incidents?page=2", false], ["/incidents?severity=critical&page=2", false]] as const) {
      await withRows(path);
      expect(refreshes(), path).toEqual([live ? 60_000 : expect.any(Function)]);
      cleanup();
    }
  });
  it("Live is on page 1 only", async () => {
    api();
    await withRows("/incidents");
    expect(screen.getByText(/^Updated/)).toBeInTheDocument();
    cleanup();
    await withRows("/incidents?page=2");
    expect(screen.queryByText(/^Updated/)).toBeNull();
  });
});

describe("while the next answer is on its way", () => {
  it("another page: no figure about the old page, the foot says which page is coming, the rows stay and are busy", async () => {
    const release = gated((q) => q.get("page") === "2", incidents, pageOf({ items: incidentRows.slice(0, 1), has_more: false }));
    await withRows("/incidents");
    await userEvent.click(screen.getByRole("link", { name: "Next page" }));
    expect(await screen.findByText("Loading page 2")).toBeInTheDocument();
    expect(screen.queryByText(/^Showing/)).toBeNull();
    expect(screen.queryByText("54 incidents, three of them open")).toBeNull();
    expect(h1()).toBe("");
    expect(rowLinks()).toHaveLength(10);
    expect(document.querySelector(".nj-page")).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("link", { name: "Page 3" })).toBeInTheDocument();
    release();
    expect(await screen.findByText(/^Showing/)).toHaveTextContent("Showing 11 to 11 of 54 incidents");
    expect(document.querySelector(".nj-page")).not.toHaveAttribute("aria-busy");
  });
  it("a filter change: the old total is not claimed for the new filter", async () => {
    const release = gated((q) => q.get("namespace") === "shop", incidents, pageOf({ items: incidentRows.slice(0, 2), total: 2, has_more: false }));
    await withRows("/incidents");
    await userEvent.type(screen.getByRole("combobox", { name: "Filter incidents" }), "shop");
    await userEvent.click(await screen.findByRole("option", { name: "Namespace is shop" }));
    expect(await screen.findByText("namespace: shop")).toBeInTheDocument();
    expect(h1()).toBe("");
    expect(screen.queryByText(/54/)).toBeNull();
    release();
    await waitFor(() => expect(h1()).toBe("Two incidents match"));
    expect(screen.getByText(/^Showing/)).toHaveTextContent("Showing 1 to 2 of 2 incidents");
  });
  it("an old empty answer is not shown as the answer to filters nobody has asked about yet", async () => {
    const release = gated((q) => q.get("namespace") === "shop", pageOf({ items: [], total: 0, has_more: false }), pageOf({ items: incidentRows.slice(0, 2), total: 2, has_more: false }));
    await open("/incidents?namespace=nope");
    await screen.findByText("No incident matches");
    await userEvent.click(screen.getByRole("button", { name: "Remove namespace: nope" }));
    await userEvent.type(screen.getByRole("combobox", { name: "Filter incidents" }), "shop");
    await userEvent.click(await screen.findByRole("option", { name: "Namespace is shop" }));
    expect(await screen.findByRole("status", { name: "Loading the incidents" })).toBeInTheDocument();
    expect(screen.queryByText("Nothing found")).toBeNull();
    release();
    await waitFor(() => expect(rowLinks()).toHaveLength(2));
  });
});

describe("the foot", () => {
  it("numbers the pages, marks the current one as no link, and Previous is not a control on page 1", async () => {
    api();
    await withRows("/incidents");
    const pages = screen.getByRole("navigation", { name: "Pages" });
    expect(screen.getByText(/^Showing/)).toHaveTextContent("Showing 1 to 10 of 54 incidents");
    expect(within(pages).getByText("1")).toHaveAttribute("aria-current", "page");
    expect(within(pages).getByRole("link", { name: "Page 2" })).toHaveAttribute("href", "/incidents?page=2");
    expect(within(pages).queryByRole("link", { name: "Previous page" })).toBeNull();
    expect(within(pages).getByRole("link", { name: "Next page" })).toHaveAttribute("rel", "next");
  });
  it("links carry the filters, leave page 1 out, and Next follows has_more, not the count", async () => {
    api(() => json(200, pageOf({ total: 5000, capped: true, has_more: true })));
    await withRows("/incidents?namespace=prod&severity=critical&resolved=false&page=100");
    const pages = screen.getByRole("navigation", { name: "Pages" });
    const q = (name: string) => new URLSearchParams(within(pages).getByRole("link", { name }).getAttribute("href")!.split("?")[1]);
    expect(Object.fromEntries(q("Next page"))).toEqual({ namespace: "prod", severity: "critical", resolved: "false", page: "101" });
    expect(within(pages).getByRole("link", { name: "Page 1" })).toHaveAttribute("href", "/incidents?namespace=prod&severity=critical&resolved=false");
  });
  it("page 3 of 6 has its neighbours; the last page has no Next", async () => {
    api(() => json(200, pageOf({ total: 54, has_more: true })));
    await withRows("/incidents?page=3");
    expect(screen.getByText(/^Showing/)).toHaveTextContent("Showing 21 to 30 of 54 incidents");
    expect(within(screen.getByRole("navigation", { name: "Pages" })).getAllByRole("listitem").map((li) => li.textContent?.trim())).toEqual(["", "1", "2", "3", "4", "5", "6", ""]);
    cleanup();
    api(() => json(200, pageOf({ total: 54, has_more: false })));
    await withRows("/incidents?page=6");
    const pages = screen.getByRole("navigation", { name: "Pages" });
    expect(within(pages).queryByRole("link", { name: "Next page" })).toBeNull();
    expect(within(pages).getByRole("link", { name: "Previous page" })).toHaveAttribute("rel", "prev");
  });
  it("a step that leads nowhere keeps its place for the eye and is no list item for a screen reader", async () => {
    api();
    await withRows("/incidents");
    const list = screen.getByRole("navigation", { name: "Pages" }).querySelector("ul")!;
    expect(list.querySelector("li[aria-hidden=true] > [data-off]")).not.toBeNull();
    // Page 1: no Previous, and the gap before Next is the only other thing not a control; the first item a reader meets is page 1.
    expect(within(list).getAllByRole("listitem")[0]).toHaveTextContent("1");
  });
  it("one page of rows gets the count and no controls", async () => {
    api(() => json(200, pageOf({ items: incidentRows.slice(0, 3), total: 3, has_more: false })));
    await withRows("/incidents");
    expect(screen.getByText(/^Showing/)).toHaveTextContent("Showing 1 to 3 of 3 incidents");
    expect(screen.queryByRole("navigation", { name: "Pages" })).toBeNull();
  });
  it("is reached by keyboard: Next is a link in tab order and Enter follows it", async () => {
    const asked = api();
    const router = await withRows("/incidents");
    screen.getByRole("link", { name: "Next page" }).focus();
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(router.state.location.search).toBe("?page=2"));
    expect(asked.at(-1)!.get("page")).toBe("2");
  });
});

describe("a read that fails", () => {
  it("says so in the list's place, keeps the field, and retries", async () => {
    let up = false;
    api(() => (up ? json(200, incidents) : apiError(503, "unavailable", "down")));
    await open("/incidents");
    expect(await screen.findByRole("alert")).toHaveTextContent("The incidents could not be read");
    expect(h1()).toBe("Incidents");
    expect(screen.getByRole("combobox", { name: "Filter incidents" })).toBeInTheDocument();
    up = true;
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(rowLinks()).toHaveLength(10));
  });
  it("a refresh that fails keeps the rows under a note with its age, and Live says so", async () => {
    let ok = true;
    api(() => (ok ? json(200, incidents) : apiError(503, "unavailable", "down")));
    await withRows("/incidents");
    ok = false;
    void queryClient.refetchQueries({ queryKey: ["incidents"] });
    expect(await screen.findByText(/Could not refresh, this is from/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try now" })).toBeInTheDocument();
    expect(rowLinks()).toHaveLength(10);
  });
});
