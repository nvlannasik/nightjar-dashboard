import { screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { components } from "../api/schema";
import { apiError, json, meOf, mockApi, renderApp } from "../test/harness";
import { incidents, NOW, overview, openCount } from "../test/fixtures";

type O = components["schemas"]["Overview"];
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(NOW)); });
afterEach(() => vi.useRealTimers());

const routes = (o: () => Response = () => json(200, overview), i: () => Response = () => json(200, incidents)) =>
  mockApi({ "GET /auth/me": () => json(200, meOf()), "GET /overview": o, "GET /incidents": i, "GET /incidents/open-count": () => json(200, openCount) });
const down = () => apiError(503, "unavailable", "store down");
const before = (a: Element, b: Element) => expect(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

describe("the page's shape", () => {
  it("reads shelf, chart, three panels, recent incidents, tokens by backend", async () => {
    routes();
    renderApp("/");
    await screen.findByRole("link", { name: "KubernetesContainerOomKiller" });
    const at = (sel: string) => document.querySelector(sel)!;
    const h2 = (name: string) => screen.getByRole("heading", { level: 2, name });
    const order = [at(".stats"), at(".chart-card"), at(".panels"), h2("Recent incidents"), h2("Token usage by backend")];
    order.slice(1).forEach((el, i) => before(order[i]!, el));
    const panels = [...at(".panels").children].map((c) => c.querySelector("h2")!.textContent);
    expect(panels).toEqual(["Outcomes", "Token usage", "Most recurring"]);
  });
  it("every shelf holds four figures (two in a panel), and its sub-lines are all or none", async () => {
    routes();
    renderApp("/");
    await screen.findByText("incidents investigated");
    const shelves = [...document.querySelectorAll("dl.stats")];
    expect(shelves.map((d) => d.querySelectorAll(".stat").length)).toEqual([4, 2]);
    for (const d of shelves) {
      const withSub = [...d.querySelectorAll(".stat")].filter((s) => s.querySelector("dd span")).length;
      expect(withSub === 0 || withSub === d.querySelectorAll(".stat").length).toBe(true);
    }
  });
  it("the token table declares its phone form, and every cell's caption names a column", async () => {
    routes();
    renderApp("/");
    const table = (await screen.findByRole("heading", { name: "Token usage by backend" })).closest("section")!.querySelector("table")!;
    expect(table).toHaveAttribute("data-pairs");
    expect(table).toHaveAttribute("data-stack");
    const heads = within(table).getAllByRole("columnheader").map((h) => h.textContent);
    expect(heads).toEqual(["Backend", "Model", "Calls", "Input", "Output", "Cache read", "Cost"]);
    const labels = [...table.querySelectorAll("td")].map((td) => td.getAttribute("data-label"));
    expect(labels).toHaveLength(heads.length * 3);
    labels.forEach((l) => expect(heads).toContain(l));
  });
  it("an empty recurring panel says no alert fired, with the window's own label", async () => {
    routes(() => json(200, { ...overview, range: "7d", recurring: [] }));
    renderApp("/?range=7d");
    expect(await screen.findByText("No alert fired in the last 7 days.")).toBeInTheDocument();
  });
});

describe("each read stands alone", () => {
  it("/incidents failing leaves the figures and the token table, and says so in its own card", async () => {
    routes(undefined, down);
    renderApp("/");
    const card = (await screen.findByRole("heading", { name: "Recent incidents" })).closest("section")!;
    expect(await within(card).findByText("Could not load this.")).toBeInTheDocument();
    expect(screen.getByText("incidents investigated")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Token usage by backend" })).toBeInTheDocument();
    expect(screen.getAllByRole("alert")).toHaveLength(1);
  });
  it("/overview failing leaves the list that can be read, and draws no figures or token table", async () => {
    routes(down);
    renderApp("/");
    expect(await screen.findByRole("link", { name: "KubernetesContainerOomKiller" })).toBeInTheDocument();
    expect(screen.getByText("Could not load this.")).toBeInTheDocument();
    expect(screen.queryByText("incidents investigated")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Token usage by backend" })).toBeNull();
  });
  it("a quiet window with no calls draws no token table", async () => {
    const quiet: O = { ...overview, tokens: { calls: 0, input: 0, output: 0, cache_read: 0, cache_creation: 0, by_backend: [] } };
    routes(() => json(200, quiet));
    renderApp("/");
    await screen.findByText("No LLM calls recorded in this window.");
    expect(screen.queryByRole("heading", { name: "Token usage by backend" })).toBeNull();
  });
});
