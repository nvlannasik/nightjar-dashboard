import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { incident, incidents, NOW, openCount, postmortem, postmortems } from "../test/fixtures";
import { apiError, findRail, json, meOf, mockApi, renderApp } from "../test/harness";

beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(NOW)); });
afterEach(() => vi.useRealTimers());

const api = (answer: () => Response = () => json(200, postmortems)) =>
  mockApi({
    "GET /auth/me": () => json(200, meOf()),
    "GET /postmortems": answer,
    "GET /incidents/open-count": () => json(200, openCount),
  });
const open = async () => { renderApp("/postmortems"); await screen.findByRole("heading", { level: 1 }); };
const rows = () => [...document.querySelectorAll<HTMLElement>(".nj-rows a")];

const many = (n: number) => ({ items: Array.from({ length: n }, (_, i) => ({ ...postmortems.items[0]!, incident_id: 1000 - i })) });
describe("a list that is cut", () => {
  it("says it shows the latest 100 when it holds exactly 100", async () => {
    api(() => json(200, many(100)));
    await open();
    expect(await screen.findByRole("heading", { level: 1, name: "The latest 100 drafts" })).toBeInTheDocument();
  });
  it("says nothing of the kind at 99", async () => {
    api(() => json(200, many(99)));
    await open();
    expect(await screen.findByRole("heading", { level: 1, name: "99 incidents have a draft to review" })).toBeInTheDocument();
    expect(screen.queryByText(/latest/i)).toBeNull();
  });
});

describe("the postmortem list", () => {
  it("says how many incidents have a draft, and lists one row each, newest first, leading to the draft", async () => {
    api();
    await open();
    expect(await screen.findByRole("heading", { level: 1, name: "Three incidents have a draft to review" })).toBeInTheDocument();
    expect(document.title).toBe("Postmortems · Nightjar");
    expect(screen.getByText(/The story around them is written by the model, so read it before you share it\./)).toBeInTheDocument();
    expect(rows()).toHaveLength(3);
    const first = within(rows()[0]!);
    expect(rows()[0]).toHaveAttribute("href", "/incidents/112/postmortem");
    expect(first.getByText("Kubernetes container oom killer in shop")).toBeInTheDocument();
    expect(first.getByText("Incident #112, shop")).toBeInTheDocument();
    expect(first.getByText("draft 2")).toBeInTheDocument();
    expect(first.getByText("3m ago")).toBeInTheDocument();
  });
  it("one incident is singular", async () => {
    api(() => json(200, { items: postmortems.items.slice(0, 1) }));
    await open();
    expect(await screen.findByRole("heading", { level: 1, name: "One incident has a draft to review" })).toBeInTheDocument();
  });
  it("names who asked, the id when Slack gave no name, and the agent when nobody did", async () => {
    api(() => json(200, { items: [
      postmortems.items[0]!,
      postmortems.items[1]!,
      { ...postmortems.items[2]!, requested_by: { id: "U0BBBB222", name: null } },
    ] }));
    await open();
    await waitFor(() => expect(rows().length).toBeGreaterThan(0));
    expect(rows()[0]).toHaveTextContent("Asked for by Alice Example");
    expect(rows()[1]).toHaveTextContent("Written by the agent");
    expect(rows()[1]).not.toHaveTextContent("Asked for by");
    expect(rows()[2]).toHaveTextContent("Asked for by U0BBBB222");
  });
  it("an incident with no namespace says only its number; the backend is not on the list", async () => {
    api();
    await open();
    await waitFor(() => expect(rows().length).toBeGreaterThan(0));
    expect(within(rows()[2]!).getByText("Incident #108")).toBeInTheDocument();
    expect(screen.queryByText("heavy-a")).toBeNull();
  });
  it("says under the rows how a draft is made, and that the agent can write one when a severe incident is resolved", async () => {
    api();
    await open();
    await waitFor(() => expect(rows().length).toBeGreaterThan(0));
    expect(screen.getByText("@agent postmortem").tagName).toBe("CODE");
    expect(screen.getByText(/mention the agent with/)).toBeInTheDocument();
    expect(screen.getByText(/The agent can also write one by itself when a severe incident is resolved\./)).toBeInTheDocument();
    expect(screen.queryByText(/hour/)).toBeNull();
    expect(screen.queryByText(/critical/i)).toBeNull();
  });
  it("with no drafts says so and how one is made, with no rows", async () => {
    api(() => json(200, { items: [] }));
    await open();
    expect(await screen.findByRole("heading", { level: 1, name: "No postmortem drafts yet" })).toBeInTheDocument();
    expect(screen.getByText("@agent postmortem").tagName).toBe("CODE");
    expect(rows()).toHaveLength(0);
    expect(screen.getAllByText("@agent postmortem")).toHaveLength(1);
  });
  it("a failed read says so and is not an empty list", async () => {
    api(() => apiError(503, "unavailable", "down"));
    renderApp("/postmortems");
    expect(await screen.findByText("The postmortem drafts could not be read")).toBeInTheDocument();
    expect(screen.queryByText("No postmortem drafts yet")).toBeNull();
  });
  it("a long name wraps and stays a link", async () => {
    api(() => json(200, { items: [{ ...postmortems.items[0]!, alertname: "A".repeat(120) }] }));
    await open();
    expect((await screen.findAllByRole("link", { name: /^A{20}/ }))).toHaveLength(1);
  });
});

describe("the rail", () => {
  it("lists Monitor as Overview, Incidents, Postmortems, Digests", async () => {
    api();
    renderApp("/postmortems");
    const nav = within((await findRail()).getByRole("navigation", { name: "Monitor" }));
    await waitFor(() => expect(nav.getAllByRole("link").slice(0, 4).map((a) => a.getAttribute("href"))).toEqual(["/", "/incidents", "/postmortems", "/digests"]));
    expect(nav.getByRole("link", { name: "Postmortems" })).toHaveAttribute("aria-current", "page");
    expect(nav.getByRole("link", { name: "Digests" })).toBeInTheDocument();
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
    const nav = await findRail();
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

describe("a draft of an incident with a headline", () => {
  it("is titled by it, with the alert's name under it, and as before without one", async () => {
    api(() => json(200, { items: [{ ...postmortems.items[0]!, headline: "<b>Orders fail</b> & more" }, { ...postmortems.items[1]!, headline: undefined } as unknown as typeof postmortems.items[0]] }));
    await open();
    const [a, b] = rows();
    expect(a).toHaveTextContent("<b>Orders fail</b> & more");
    expect(a).toHaveTextContent("Incident #112, KubernetesContainerOomKiller, shop");
    expect(b).toHaveTextContent("High error rate in shop");
  });
});
