import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { incident, incidents, NOW, openCount, postmortem, postmortems } from "../test/fixtures";
import { apiError, json, meOf, mockApi, renderApp } from "../test/harness";

beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(NOW)); });
afterEach(() => vi.useRealTimers());

const api = (answer: () => Response = () => json(200, postmortems)) =>
  mockApi({
    "GET /auth/me": () => json(200, meOf()),
    "GET /postmortems": answer,
    "GET /incidents/open-count": () => json(200, openCount),
  });
const open = async () => { renderApp("/postmortems"); await screen.findByRole("heading", { level: 1, name: "Postmortems" }); };
const rows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);

const many = (n: number) => ({ items: Array.from({ length: n }, (_, i) => ({ ...postmortems.items[0]!, incident_id: 1000 - i })) });
describe("a list that is cut", () => {
  it("says it shows the latest 100 when it holds exactly 100", async () => {
    api(() => json(200, many(100)));
    await open();
    expect(await screen.findByText(/^The latest 100 incidents with a draft/)).toBeInTheDocument();
  });
  it("says nothing of the kind at 99", async () => {
    api(() => json(200, many(99)));
    await open();
    expect(await screen.findByText(/^99 incidents with a draft/)).toBeInTheDocument();
    expect(screen.queryByText(/latest/i)).toBeNull();
  });
});

describe("the postmortem list", () => {
  it("counts the incidents with a draft and lists one row each, newest first, linking the draft and the incident", async () => {
    api();
    await open();
    await screen.findByRole("table");
    expect(document.title).toBe("Postmortems · Nightjar");
    expect(screen.getByText(/^3 incidents with a draft/)).toBeInTheDocument();
    expect(rows()).toHaveLength(3);
    const first = within(rows()[0]!);
    expect(first.getByRole("link", { name: "KubernetesContainerOomKiller" })).toHaveAttribute("href", "/incidents/112/postmortem");
    expect(first.getByRole("link", { name: "Incident #112" })).toHaveAttribute("href", "/incidents/112");
    expect(first.getByText("critical")).toBeInTheDocument();
    expect(first.getByText("heavy-a")).toBeInTheDocument();
    expect(first.getByText("2")).toHaveAttribute("data-label", "Revisions");
  });
  it("a person is their name with the id beside it; a person Slack could not name is the id; nobody is 'automatic'", async () => {
    api();
    await open();
    await screen.findByRole("table");
    expect(rows()[0]).toHaveTextContent("Alice Example U0AAAA111");
    // The agent stores NULL for the draft it writes itself when a critical incident resolves.
    expect(rows()[1]).toHaveTextContent("automatic");
    expect(rows()[1]).not.toHaveTextContent("unknown");
    expect(within(rows()[2]!).getByText("U0BBBB222").tagName).toBe("CODE");
  });
  it("a row without a namespace or a backend shows a dash and 'unknown', never a blank", async () => {
    api();
    await open();
    await screen.findByRole("table");
    const last = rows()[2]!;
    expect(last.querySelector('td[data-label="Namespace"]')).toHaveTextContent("—");
    expect(last.querySelector('td[data-label="Backend"]')).toHaveTextContent("unknown");
  });
  it("declares its phone form and takes the severity's tone on each row", async () => {
    api();
    await open();
    const t = await screen.findByRole("table");
    expect(t).toHaveAttribute("data-stack");
    expect(rows()[0]).toHaveAttribute("data-tone", "critical");
  });
  it("a single incident is singular", async () => {
    api(() => json(200, { items: postmortems.items.slice(0, 1) }));
    await open();
    expect(await screen.findByText(/^1 incident with a draft/)).toBeInTheDocument();
  });
  it("with no drafts says how one is made, in Slack", async () => {
    api(() => json(200, { items: [] }));
    await open();
    expect(await screen.findByText("No postmortem drafts yet.")).toBeInTheDocument();
    expect(screen.getByText(/@agent postmortem/)).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });
  it("a failed read says so and is not an empty list", async () => {
    api(() => apiError(503, "unavailable", "down"));
    await open();
    expect(await screen.findByText("Could not load this.")).toBeInTheDocument();
    expect(screen.queryByText("No postmortem drafts yet.")).toBeNull();
  });
});

describe("the rail", () => {
  it("lists Monitor as Overview, Incidents, Postmortems, Daily digests", async () => {
    api();
    renderApp("/postmortems");
    const nav = within(await screen.findByRole("navigation", { name: "Primary" }));
    await waitFor(() => expect(nav.getAllByRole("link").slice(0, 4).map((a) => a.getAttribute("href"))).toEqual(["/", "/incidents", "/postmortems", "/digests"]));
    expect(nav.getByRole("link", { name: "Postmortems" })).toHaveAttribute("aria-current", "page");
    expect(nav.getByRole("link", { name: "Daily digests" })).toBeInTheDocument();
  });
});

describe("the rail marks the page it is on", () => {
  const at = async (path: string, current: string | RegExp) => {
    mockApi({
      "GET /auth/me": () => json(200, meOf()),
      "GET /incidents": () => json(200, incidents),
      "GET /incidents/112": () => json(200, incident),
      "GET /incidents/112/harness": () => json(200, { items: [] }),
      "GET /incidents/112/postmortem": () => json(200, postmortem),
      "GET /postmortems": () => json(200, postmortems),
      "GET /incidents/open-count": () => json(200, openCount),
    });
    renderApp(path);
    const nav = within(await screen.findByRole("navigation", { name: "Primary" }));
    await waitFor(() => expect(nav.getByRole("link", { name: current })).toHaveAttribute("aria-current", "page"));
    return nav;
  };
  const cur = (nav: Awaited<ReturnType<typeof at>>) => nav.getAllByRole("link").filter((a) => a.getAttribute("aria-current") === "page").map((a) => a.getAttribute("href"));
  it("a draft counts for Postmortems and not for Incidents", async () => {
    expect(cur(await at("/incidents/112/postmortem", "Postmortems"))).toEqual(["/postmortems"]);
  });
  it("the list and an incident still mark Incidents", async () => {
    expect(cur(await at("/incidents", /^Incidents/))).toEqual(["/incidents"]);
  });
  it("an incident page marks Incidents", async () => {
    expect(cur(await at("/incidents/112", /^Incidents/))).toEqual(["/incidents"]);
  });
});
