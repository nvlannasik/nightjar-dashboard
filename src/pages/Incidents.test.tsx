import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "../api/queryClient";
import type { components } from "../api/schema";
import { incidentRows, incidents, NOW, openCount } from "../test/fixtures";
import { apiError, json, meOf, mockApi, renderApp } from "../test/harness";

type Page = components["schemas"]["IncidentPage"];
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(NOW)); });
afterEach(() => vi.useRealTimers());

/** Serves /incidents from `answer`, keeping each request's query for the test to read. */
function api(answer: (q: URLSearchParams) => Response | Promise<Response> = () => json(200, incidents)) {
  const asked: URLSearchParams[] = [];
  mockApi({
    "GET /auth/me": () => json(200, meOf()),
    "GET /incidents": (req) => { const q = new URL(req.url).searchParams; asked.push(q); return answer(q); },
    "GET /incidents/open-count": () => json(200, openCount),
  });
  return asked;
}
const open = async (path: string) => { const router = renderApp(path); await screen.findByRole("heading", { level: 1, name: "Incidents" }); return router; };
const withRows = async (path: string) => { const router = await open(path); await screen.findAllByRole("row"); return router; };
const pageOf = (o: Partial<Page>): Page => ({ ...incidents, ...o });
const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement;
const refreshes = () => queryClient.getQueryCache().findAll({ queryKey: ["incidents"] }).flatMap((q) => q.observers.map((o) => o.options.refetchInterval));

describe("the list", () => {
  it("counts the incidents and the ones firing, then shows ten rows, each a link to its page", async () => {
    api();
    await withRows("/incidents");
    expect(screen.getByText(/^54 incidents/)).toBeInTheDocument();
    expect(screen.getByText("3 firing now")).toBeInTheDocument();
    expect(document.title).toBe("Incidents · Nightjar");
    expect(screen.getAllByRole("row")).toHaveLength(11);
    expect(screen.getByRole("link", { name: "KubernetesContainerOomKiller" })).toHaveAttribute("href", "/incidents/112");
  });
  it("says what the count counts when it is filtered, and 5,000+ when the API stopped counting", async () => {
    api(() => json(200, pageOf({ total: 5000, capped: true })));
    await withRows("/incidents?namespace=shop");
    expect(screen.getByText(/^5,000\+ incidents match these filters/)).toBeInTheDocument();
    expect(screen.getByText("Showing", { exact: false })).toHaveTextContent("Showing 1–10 of 5,000+ incidents");
  });
  it("a single incident is singular", async () => {
    api(() => json(200, pageOf({ items: incidentRows.slice(0, 1), total: 1, has_more: false })));
    await withRows("/incidents");
    expect(screen.getByText(/^1 incident(?!s)/)).toBeInTheDocument();
    expect(screen.getByText("Showing", { exact: false })).toHaveTextContent("Showing 1–1 of 1 incident");
  });
  it("one match under a filter is 'matches', not 'match'", async () => {
    api(() => json(200, pageOf({ items: incidentRows.slice(0, 1), total: 1, has_more: false })));
    await withRows("/incidents?namespace=shop");
    expect(screen.getByText(/^1 incident matches these filters/)).toBeInTheDocument();
  });
  it("the count is a status, so a filter's result is announced", async () => {
    api();
    await withRows("/incidents");
    expect(screen.getByRole("status")).toHaveTextContent(/^54 incidents/);
  });
  it("shows a cluster column and a cluster switch only when the agent has clusters", async () => {
    api();
    await withRows("/incidents");
    expect(screen.getByRole("columnheader", { name: "Cluster" })).toBeInTheDocument();
    const sw = screen.getByRole("navigation", { name: "Cluster" });
    expect(within(sw).getAllByRole("link").map((a) => a.textContent)).toEqual(["All", "dev", "stg"]);
    expect(within(sw).getByRole("link", { name: "All" })).toHaveAttribute("aria-current", "true");
  });
  it("has neither with one cluster", async () => {
    api(() => json(200, pageOf({ clusters: [] })));
    await withRows("/incidents");
    expect(screen.queryByRole("navigation", { name: "Cluster" })).toBeNull();
    expect(screen.queryByRole("columnheader", { name: "Cluster" })).toBeNull();
  });
  it("the state switch and the cluster switch are links that keep every other filter and drop the page", async () => {
    api();
    await withRows("/incidents?namespace=shop&page=2");
    const state = screen.getByRole("navigation", { name: "Incident state" });
    expect(within(state).getByRole("link", { name: "Resolved" })).toHaveAttribute("href", "/incidents?namespace=shop&resolved=true");
    expect(within(state).getByRole("link", { name: "All" })).toHaveAttribute("aria-current", "true");
    expect(within(state).getByRole("link", { name: /^Firing/ })).toHaveTextContent("Firing3");
    expect(within(screen.getByRole("navigation", { name: "Cluster" })).getByRole("link", { name: "stg" })).toHaveAttribute("href", "/incidents?namespace=shop&cluster=stg");
  });
  it("no rows on page 1 says the filters matched nothing, and offers no pager", async () => {
    api(() => json(200, pageOf({ items: [], total: 0, has_more: false })));
    await open("/incidents?namespace=nope");
    expect(await screen.findByText("No incidents match these filters.")).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Pagination" })).toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
  });
  it("an empty, unfiltered list is not blamed on filters", async () => {
    api(() => json(200, pageOf({ items: [], total: 0, has_more: false })));
    await open("/incidents");
    expect(await screen.findByText("No incidents yet.")).toBeInTheDocument();
  });
  it("?page=999 says the range ended, with the total and a way back that keeps the filters", async () => {
    api(() => json(200, pageOf({ items: [], total: 12, has_more: false })));
    await open("/incidents?namespace=prod&page=999");
    expect(await screen.findByText("Nothing on page 999.")).toBeInTheDocument();
    expect(screen.getByText(/matches 12 incidents/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to the first page" })).toHaveAttribute("href", "/incidents?namespace=prod");
    expect(screen.queryByText(/Widen the date range/)).toBeNull();
  });
});

describe("asking the API", () => {
  it("sends the API's names: state, and the reader's own days as instants", async () => {
    const TZ = process.env.TZ;
    process.env.TZ = "Asia/Jakarta";
    try {
      const asked = api();
      await withRows("/incidents?from=2026-12-20&to=2026-12-20&resolved=false&severity=unknown&page=2");
      expect(Object.fromEntries(asked.at(-1)!)).toEqual({
        from: "2026-12-19T17:00:00Z", to: "2026-12-20T17:00:00Z", state: "open", severity: "unknown", page: "2",
      });
    } finally { if (TZ === undefined) delete process.env.TZ; else process.env.TZ = TZ; }
  });
  it("unfiltered, it asks what the Overview asks, so the two share one cache entry", async () => {
    const asked = api();
    await withRows("/incidents");
    expect(Object.fromEntries(asked[0]!)).toEqual({ page: "1" });
  });
  it("a filter the API refuses is a load error, not an empty list", async () => {
    api(() => apiError(422, "invalid", "to is before from"));
    await open("/incidents?from=2026-12-20&to=2026-12-01");
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load this.");
    expect(screen.queryByText("No incidents match these filters.")).toBeNull();
    expect(screen.getByRole("button", { name: "Apply filters" })).toBeInTheDocument();
  });
  it("Apply with nothing changed replaces the history entry, so Back is not a dead button", async () => {
    api();
    const router = await withRows("/incidents?namespace=shop");
    await userEvent.click(screen.getByRole("button", { name: "Apply filters" }));
    expect(router.state.historyAction).toBe("REPLACE");
    await userEvent.type(field("Alert"), "Pod");
    await userEvent.click(screen.getByRole("button", { name: "Apply filters" }));
    expect(router.state.historyAction).toBe("PUSH");
  });
  it("page 1 refetches by itself, with any filter; a later page does not", async () => {
    api();
    for (const [path, live] of [["/incidents", true], ["/incidents?severity=critical", true], ["/incidents?verdict=worse", true],
      ["/incidents?page=2", false], ["/incidents?severity=critical&page=2", false]] as const) {
      await withRows(path);
      // Not live: only the client's default, which asks again just after a failure.
      expect(refreshes(), path).toEqual([live ? 60_000 : expect.any(Function)]);
      cleanup();
    }
  });
  it("while another page loads, the rows shown stay and are marked busy", async () => {
    let release = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    api(async (q) => {
      if (q.get("page") === "2") { await gate; return json(200, pageOf({ items: incidentRows.slice(0, 1), has_more: false })); }
      return json(200, incidents);
    });
    await withRows("/incidents");
    await userEvent.click(screen.getByRole("link", { name: "Next page" }));
    const card = screen.getByRole("table").closest("section")!;
    await waitFor(() => expect(card).toHaveAttribute("aria-busy", "true"));
    expect(screen.getAllByRole("row")).toHaveLength(11);
    release();
    await waitFor(() => expect(screen.getAllByRole("row")).toHaveLength(2));
    expect(screen.getByRole("table").closest("section")).not.toHaveAttribute("aria-busy", "true");
  });
});

/** A /incidents handler that holds every request matching `hold` until `release()`. */
function gated(hold: (q: URLSearchParams) => boolean, first: Page, then: Page) {
  let release = () => {};
  const gate = new Promise<void>((r) => { release = r; });
  api(async (q) => { if (hold(q)) { await gate; return json(200, then); } return json(200, first); });
  return release;
}
const none = (o: Partial<Page> = {}) => pageOf({ items: [], total: 0, has_more: false, ...o });

describe("while the next answer is on its way", () => {
  it("another page: no figure about the old page, the pager says which page is coming, the links stay", async () => {
    const release = gated((q) => q.get("page") === "2", incidents, pageOf({ items: incidentRows.slice(0, 1), has_more: false }));
    await withRows("/incidents");
    await userEvent.click(screen.getByRole("link", { name: "Next page" }));
    expect(await screen.findByText("Loading page 2…")).toBeInTheDocument();
    expect(screen.queryByText(/Showing/)).toBeNull();
    expect(screen.queryByText(/^54 incidents/)).toBeNull();
    expect(screen.getByText(/^Loading…/)).toBeInTheDocument();
    expect(screen.getByText("3 firing now")).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Cluster" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Page 3" })).toBeInTheDocument();
    release();
    expect(await screen.findByText(/Showing/)).toHaveTextContent("Showing 11–11 of 54 incidents");
    expect(screen.queryByText(/Loading/)).toBeNull();
  });
  it("a filter change: the old total is not claimed for the new filter", async () => {
    const release = gated((q) => q.get("namespace") === "shop", incidents, pageOf({ items: incidentRows.slice(0, 2), total: 2, has_more: false }));
    await withRows("/incidents");
    await userEvent.type(field("Namespace"), "shop{Enter}");
    expect(await screen.findByText(/^Loading…/)).toBeInTheDocument();
    expect(screen.queryByText(/54/)).toBeNull();
    expect(screen.queryByText(/match these filters/)).toBeNull();
    release();
    expect(await screen.findByText(/^2 incidents match these filters/)).toBeInTheDocument();
    expect(screen.getByText(/Showing/)).toHaveTextContent("Showing 1–2 of 2 incidents");
  });
  it("an old empty answer is not shown as the answer to filters nobody has asked about yet", async () => {
    const release = gated((q) => q.get("namespace") === "shop", none(), pageOf({ items: incidentRows.slice(0, 2), total: 2, has_more: false }));
    await open("/incidents?namespace=nope");
    await screen.findByText("No incidents match these filters.");
    await userEvent.clear(field("Namespace"));
    await userEvent.type(field("Namespace"), "shop{Enter}");
    expect(await screen.findByText("Loading…", { selector: "p.note" })).toBeInTheDocument();
    expect(screen.queryByText("No incidents match these filters.")).toBeNull();
    release();
    expect(await screen.findAllByRole("row")).toHaveLength(3);
  });
  it("the chip and the form describe the new request, so they stay", async () => {
    const release = gated((q) => q.get("page") === "2", incidents, incidents);
    await withRows("/incidents?verdict=worse");
    await userEvent.click(screen.getByRole("link", { name: "Next page" }));
    expect(await screen.findByText("Loading page 2…")).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Active filters" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Apply filters" })).toBeEnabled();
    release();
  });
});

describe("the pager", () => {
  it("numbers the pages, marks the current one as no link, and Previous is dead on page 1", async () => {
    api();
    await withRows("/incidents");
    const pager = screen.getByRole("navigation", { name: "Pagination" });
    expect(within(pager).getByText("1")).toHaveAttribute("aria-current", "page");
    expect(within(pager).getByRole("link", { name: "Page 2" })).toHaveAttribute("href", "/incidents?page=2");
    expect(within(pager).queryByRole("link", { name: "Previous page" })).toBeNull();
    expect(within(pager).getByRole("link", { name: "Next page" })).toHaveAttribute("rel", "next");
  });
  it("links carry the filters, leave page 1 out of the link, and Next follows has_more, not the count", async () => {
    api(() => json(200, pageOf({ total: 5000, capped: true, has_more: true })));
    await withRows("/incidents?namespace=prod&severity=critical&resolved=false&page=100");
    const pager = screen.getByRole("navigation", { name: "Pagination" });
    const q = (name: string) => new URLSearchParams(within(pager).getByRole("link", { name }).getAttribute("href")!.split("?")[1]);
    expect(Object.fromEntries(q("Next page"))).toEqual({ namespace: "prod", severity: "critical", resolved: "false", page: "101" });
    expect(within(pager).getByRole("link", { name: "Page 1" })).toHaveAttribute("href", "/incidents?namespace=prod&severity=critical&resolved=false");
  });
  it("the last page has no Next", async () => {
    api(() => json(200, pageOf({ total: 54, has_more: false })));
    await withRows("/incidents?page=6");
    const pager = screen.getByRole("navigation", { name: "Pagination" });
    expect(within(pager).queryByRole("link", { name: "Next page" })).toBeNull();
    expect(within(pager).getByRole("link", { name: "Previous page" })).toHaveAttribute("rel", "prev");
  });
  it("one page of rows gets the count and no controls", async () => {
    api(() => json(200, pageOf({ items: incidentRows.slice(0, 3), total: 3, has_more: false })));
    await withRows("/incidents");
    expect(screen.getByRole("navigation", { name: "Pagination" })).toHaveTextContent("Showing 1–3 of 3 incidents");
    expect(screen.queryByRole("link", { name: "Page 1" })).toBeNull();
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

describe("the form", () => {
  it("holds what the URL holds", async () => {
    api();
    await withRows("/incidents?from=2026-12-01&alertname=PodCrashLooping&namespace=shop&severity=warning&resolved=true");
    expect(field("From").value).toBe("2026-12-01");
    expect(field("Alert").value).toBe("PodCrashLooping");
    expect(field("Namespace").value).toBe("shop");
    expect(field("Severity").value).toBe("warning");
    expect(field("State").value).toBe("true");
  });
  it("marks `any` selected when nothing is set, and keeps a severity the options do not list", async () => {
    api();
    await withRows("/incidents");
    expect(field("Severity").value).toBe("");
    expect(field("State").value).toBe("");
    cleanup();
    await withRows("/incidents?severity=high");
    expect(field("Severity").value).toBe("high");
    expect(within(field("Severity")).getByRole("option", { name: "high" })).toBeInTheDocument();
  });
  it("takes identifiers as typed: no capital, no correction, no autocomplete", async () => {
    api();
    await withRows("/incidents");
    for (const name of ["Alert", "Namespace"]) {
      expect(field(name)).toHaveAttribute("autocapitalize", "none");
      expect(field(name)).toHaveAttribute("autocomplete", "off");
      expect(field(name)).toHaveAttribute("spellcheck", "false");
    }
  });
  it("Apply writes the URL and returns to page 1", async () => {
    api();
    const router = await withRows("/incidents?namespace=shop&page=3");
    await userEvent.type(field("Alert"), "PodCrashLooping");
    await userEvent.selectOptions(field("State"), "false");
    await userEvent.click(screen.getByRole("button", { name: "Apply filters" }));
    await waitFor(() => expect(router.state.location.search).toBe("?alertname=PodCrashLooping&namespace=shop&resolved=false"));
  });
  it("stops the two text fields at the API's limit, which it refuses above with a 422", async () => {
    api();
    await withRows("/incidents");
    for (const name of ["Alert", "Namespace"]) expect(field(name)).toHaveAttribute("maxlength", "256");
  });
  it("Enter in a field applies, and focus stays in the form", async () => {
    api();
    const router = await withRows("/incidents");
    await userEvent.type(field("Namespace"), "shop{Enter}");
    await waitFor(() => expect(router.state.location.search).toBe("?namespace=shop"));
    expect(field("Namespace")).toHaveFocus();
  });
  it("Apply keeps the verdict and the cluster, which the form has no field for", async () => {
    api();
    const router = await withRows("/incidents?verdict=worse&cluster=stg");
    await userEvent.type(field("Namespace"), "shop");
    await userEvent.click(screen.getByRole("button", { name: "Apply filters" }));
    await waitFor(() => expect(router.state.location.search).toBe("?namespace=shop&verdict=worse&cluster=stg"));
  });
  it("Clear is there only when something is filtered, and empties the URL and the form", async () => {
    api();
    const router = await withRows("/incidents");
    expect(screen.queryByRole("link", { name: "Clear" })).toBeNull();
    await userEvent.type(field("Namespace"), "shop{Enter}");
    await userEvent.click(await screen.findByRole("link", { name: "Clear" }));
    await waitFor(() => expect(router.state.location.search).toBe(""));
    expect(field("Namespace").value).toBe("");
    expect(screen.queryByRole("link", { name: "Clear" })).toBeNull();
  });
  it("Back restores the form's fields", async () => {
    api();
    const router = await withRows("/incidents");
    await userEvent.type(field("Namespace"), "shop{Enter}");
    await waitFor(() => expect(router.state.location.search).toBe("?namespace=shop"));
    await router.navigate(-1);
    await waitFor(() => expect(field("Namespace").value).toBe(""));
    await router.navigate(1);
    await waitFor(() => expect(field("Namespace").value).toBe("shop"));
  });
});

describe("the verdict chip", () => {
  it("shows a verdict from the URL, and its × removes only it", async () => {
    api();
    const router = await withRows("/incidents?namespace=shop&verdict=worse&cluster=stg&page=2");
    const chip = screen.getByRole("list", { name: "Active filters" });
    expect(chip).toHaveTextContent("Verdictworse");
    await userEvent.click(within(chip).getByRole("link", { name: "Remove the worse verdict filter" }));
    await waitFor(() => expect(router.state.location.search).toBe("?namespace=shop&cluster=stg"));
    expect(screen.queryByRole("list", { name: "Active filters" })).toBeNull();
  });
  it("is not there for a verdict that is not one", async () => {
    api();
    await withRows("/incidents?verdict=bad");
    expect(screen.queryByRole("list", { name: "Active filters" })).toBeNull();
  });
});

describe("a read that fails", () => {
  it("says so, keeps the form, and retries", async () => {
    let up = false;
    api(() => (up ? json(200, incidents) : apiError(503, "unavailable", "down")));
    await open("/incidents");
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load this.");
    expect(screen.queryByText(/^54 incidents/)).toBeNull();
    up = true;
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findAllByRole("row")).toHaveLength(11);
  });
});

describe("when the list cannot be refreshed or the count cannot be read", () => {
  const flip = (ok: boolean) => ok ? json(200, incidents) : apiError(503, "unavailable", "down");
  it("'updates every 60s' is shown only while the last refresh worked", async () => {
    let ok = true;
    api(() => flip(ok));
    await withRows("/incidents");
    expect(screen.getByText("updates every 60s")).toBeInTheDocument();
    ok = false;
    void queryClient.refetchQueries({ queryKey: ["incidents"] });
    expect(await screen.findByText(/Could not refresh/)).toBeInTheDocument();
    expect(screen.queryByText("updates every 60s")).toBeNull();
  });
  it("a firing count that could not be read is not shown as none: the lede says so", async () => {
    mockApi({
      "GET /auth/me": () => json(200, meOf()), "GET /incidents": () => json(200, incidents),
      "GET /incidents/open-count": () => apiError(503, "unavailable", "down"),
    });
    renderApp("/incidents");
    await screen.findAllByRole("row");
    expect(await screen.findByText(/the number firing now could not be read/)).toBeInTheDocument();
    expect(screen.queryByText(/firing now$/)).toBeNull();
  });
  it("while the count loads for the first time the lede says nothing about it", async () => {
    mockApi({
      "GET /auth/me": () => json(200, meOf()), "GET /incidents": () => json(200, incidents),
      "GET /incidents/open-count": () => new Promise<Response>(() => {}),
    });
    renderApp("/incidents");
    await screen.findAllByRole("row");
    expect(screen.queryByText(/firing now/)).toBeNull();
    expect(screen.queryByText(/could not be read/)).toBeNull();
  });
});
