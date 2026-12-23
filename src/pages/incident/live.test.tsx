import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "../../api/queryClient";
import { incident, NOW, openCount } from "../../test/fixtures";
import { apiError, json, meOf, mockApi, renderApp } from "../../test/harness";
import { ago, MIN, open, fixedClock } from "../../test/incident";

fixedClock();

const routes = (answer: () => Response | Promise<Response>) => ({
  "GET /auth/me": () => json(200, meOf()),
  "GET /incidents/112": answer,
  "GET /incidents/112/harness": () => json(200, { items: [] }),
  "GET /incidents/open-count": () => json(200, openCount),
});
const settle = (ms = 100) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

describe("an open page keeps up with the incident", () => {
  afterEach(() => vi.useRealTimers());
  // The clock advances too: every claim ("firing", "open 51m", "check overdue") is read against it.
  const clock = () => { vi.useRealTimers(); vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout", "setInterval", "clearInterval"] }); vi.setSystemTime(new Date(NOW)); };

  it("replaces a firing page with the resolved one, and a pending check with its verdict, without a reload", async () => {
    clock();
    let n = 0;
    const later = { ...incident, resolved_at: ago(-5 * MIN), remediations: incident.remediations.map((r) => (r.id === 34
      ? { ...r, check: { status: "done", verdict: "recovered", detail: "the alert cleared", checked_at: ago(-6 * MIN), due_at: null } } : r)) };
    mockApi(routes(() => json(200, ++n === 1 ? incident : later)));
    renderApp("/incidents/112");
    await settle(); await settle();
    expect(screen.getByText("Still firing")).toBeInTheDocument();
    // the lifecycle step and the table row say it, from one reading
    expect(screen.getAllByText("next check in 4m")).toHaveLength(2);
    await settle(61_000); await settle();
    expect(screen.queryByText("Still firing")).toBeNull();
    expect(screen.queryAllByText(/next check in/)).toHaveLength(0);
    expect(within(document.querySelector(".title-meta") as HTMLElement).getByText("resolved")).toBeInTheDocument();
    expect(screen.getByText("the alert cleared")).toBeInTheDocument();
  });
  it("a failed refresh keeps the page and says how old it is", async () => {
    clock();
    let n = 0;
    mockApi(routes(() => (++n === 1 ? json(200, incident) : apiError(503, "unavailable", "down"))));
    renderApp("/incidents/112");
    await settle(); await settle();
    await settle(61_000); await settle();
    expect(screen.getByRole("status")).toHaveTextContent(/^Could not refresh\.$/);
    expect(screen.getByRole("status").closest("p")).toHaveTextContent(/^Could not refresh\. Showing data from/);
    expect(screen.getByRole("heading", { level: 1, name: incident.alertname })).toBeInTheDocument();
    expect(screen.getByText("Still firing")).toBeInTheDocument();
  });
});

describe("the head", () => {
  it("names the incident while it loads, and the page's title with it", async () => {
    mockApi(routes(() => new Promise<Response>(() => {})));
    renderApp("/incidents/112");
    expect(await screen.findByRole("heading", { level: 1, name: "Incident #112" })).toBeInTheDocument();
    // the eyebrow does not repeat the heading while the name is not known
    expect(screen.getByText("Incident", { selector: ".eyebrow" })).toBeInTheDocument();
    expect(document.title).toBe("Incident #112 · Nightjar");
  });
  it("keeps it when the read fails, above the failure", async () => {
    mockApi(routes(() => apiError(503, "unavailable", "down")));
    renderApp("/incidents/112");
    expect(await screen.findByText("Could not load this.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Incident #112" })).toBeInTheDocument();
  });
  it("becomes the alert's name once known", async () => {
    await open();
    expect(screen.queryByRole("heading", { level: 1, name: "Incident #112" })).toBeNull();
    expect(screen.getByText("Incident #112", { selector: ".eyebrow" })).toBeInTheDocument();
  });
  it("an incident that is not there has no head of its own", async () => {
    mockApi({ ...routes(() => apiError(404, "not_found", "no")), "GET /incidents/999": () => apiError(404, "not_found", "no") });
    renderApp("/incidents/999");
    expect(await screen.findByText("No such incident.")).toBeInTheDocument();
    expect(screen.queryByText("Incident #999")).toBeNull();
  });
});

describe("the contents are addresses the page can open", () => {
  const scrolled: Element[] = [];
  Element.prototype.scrollIntoView = function (this: Element) { scrolled.push(this); };
  const target = (id: string) => document.getElementById(id);

  it("opening a hash scrolls to its panel once the data is there, and only once", async () => {
    scrolled.length = 0;
    await open(incident, "admin", "/incidents/112#remediation");
    expect(scrolled).toContain(target("remediation"));
    const n = scrolled.length;
    await act(async () => { await queryClient.refetchQueries({ queryKey: ["incident", 112] }); });
    expect(scrolled).toHaveLength(n);
  });
  it("an entry is a navigation: Back goes entry by entry, and the path never changes", async () => {
    const { router } = await open();
    const toc = within(screen.getByRole("navigation", { name: "On this page" }));
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await user.click(toc.getByRole("link", { name: "Remediation · 5" }));
    await user.click(toc.getByRole("link", { name: "On-call feedback · 1" }));
    expect(router.state.location).toMatchObject({ pathname: "/incidents/112", hash: "#feedback" });
    await act(async () => { await router.navigate(-1); });
    expect(router.state.location).toMatchObject({ pathname: "/incidents/112", hash: "#remediation" });
    await act(async () => { await router.navigate(-1); });
    expect(router.state.location).toMatchObject({ pathname: "/incidents/112", hash: "" });
  });
});
