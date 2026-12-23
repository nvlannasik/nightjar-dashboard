import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "../api/queryClient";
import type { components } from "../api/schema";
import { harness, incident, incidentEmpty, NOW, openCount } from "../test/fixtures";
import { apiError, json, meOf, mockApi, renderApp } from "../test/harness";

type D = components["schemas"]["IncidentDetail"];
type R = components["schemas"]["Remediation"];
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(NOW)); });
afterEach(() => vi.useRealTimers());

const MIN = 60_000;
const ago = (ms: number) => new Date(Date.parse(NOW) - ms).toISOString();
const api = (d: D = incident, role = "admin", extra: Record<string, () => Response> = {}) =>
  mockApi({
    "GET /auth/me": () => json(200, meOf({ role: role as never })),
    [`GET /incidents/${d.id}`]: () => json(200, d),
    [`GET /incidents/${d.id}/harness`]: () => json(200, d === incident ? harness : { items: [] }),
    "GET /incidents/open-count": () => json(200, openCount),
    ...extra,
  });
const open = async (d: D = incident, role = "admin") => {
  const seen = api(d, role);
  const router = renderApp(`/incidents/${d.id}`);
  await screen.findByRole("heading", { level: 1, name: d.alertname });
  return { seen, router };
};
const panel = (name: string) => screen.getByRole("heading", { level: 2, name }).closest("section")!;
const withRem = (o: Partial<R>): D => ({ ...incident, remediations: [{ ...incident.remediations[0]!, check: null, ...o }] });
const verdictCell = () => document.querySelector<HTMLElement>('#remediation td[data-label="Verdict"]')!;
const row = () => document.querySelector<HTMLElement>("#remediation tbody tr")!;
const check = (o: Partial<NonNullable<R["check"]>>): NonNullable<R["check"]> => ({ status: "pending", verdict: null, detail: null, checked_at: null, due_at: ago(-4 * MIN), ...o });

describe("the page", () => {
  it("names the incident, its state and its cluster, and links its thread, trace and draft", async () => {
    await open();
    expect(document.title).toBe("KubernetesContainerOomKiller · Nightjar");
    expect(screen.getByText("Incident #112")).toBeInTheDocument();
    const head = document.querySelector(".title-meta")!;
    expect(within(head as HTMLElement).getByText("critical")).toBeInTheDocument();
    expect(within(head as HTMLElement).getByText("firing")).toBeInTheDocument();
    expect(within(head as HTMLElement).getByText("☸ dev")).toBeInTheDocument();
    const slack = screen.getByRole("link", { name: "Open the Slack thread →" });
    expect(slack).toHaveAttribute("href", "https://slack.com/app_redirect?channel=C0EXAMPLE1&message_ts=1797900000.000100");
    expect(slack).toHaveAttribute("rel", "noreferrer noopener");
    expect(slack).toHaveAttribute("target", "_blank");
    expect(screen.getByRole("link", { name: "Open in Jaeger" })).toHaveAttribute("href", incident.trace_url);
    expect(screen.getByRole("link", { name: "Postmortem draft →" })).toHaveAttribute("href", "/incidents/112/postmortem");
  });
  it("encodes the channel and the thread, so a & or # cannot add a parameter or a fragment", async () => {
    await open({ ...incident, slack: { channel: "C1&x=1", thread_ts: "1.0#frag" } });
    expect(screen.getByRole("link", { name: "Open the Slack thread →" })).toHaveAttribute("href",
      "https://slack.com/app_redirect?channel=C1%26x%3D1&message_ts=1.0%23frag");
  });
  it("a trace URL that is not http(s) is no link", async () => {
    await open({ ...incident, trace_url: "javascript:alert(1)" });
    expect(screen.queryByRole("link", { name: "Open in Jaeger" })).toBeNull();
  });
  it("a child links to its parent", async () => {
    await open(incidentEmpty);
    expect(screen.getByRole("link", { name: "Merged into #112 →" })).toHaveAttribute("href", "/incidents/112");
  });
  it("shows the lifecycle and the facts: open for, namespace and cluster, confidence, the investigation", async () => {
    await open();
    expect(within(screen.getByRole("list", { name: "Incident lifecycle" })).getAllByRole("listitem")).toHaveLength(5);
    const facts = screen.getByLabelText("Incident facts");
    expect(within(facts).getByText("Open for").closest(".stat")).toHaveAttribute("data-tone", "warning");
    expect(within(facts).getByText("Open for").closest(".stat")).toHaveTextContent("40mstill firing");
    expect(within(facts).getByText("Namespace").closest(".stat")).toHaveTextContent("shopcluster dev");
    expect(within(facts).getByText("Confidence").closest(".stat")).not.toHaveAttribute("data-tone");
    expect(within(facts).getByText("Investigation").closest(".stat")).toHaveTextContent("11 calls243k tokens");
  });
  it("a resolved incident states its time to resolve, untoned", async () => {
    await open({ ...incident, resolved_at: ago(10 * MIN) });
    const t = screen.getByText("Time to resolve").closest(".stat")!;
    expect(t).toHaveTextContent("30mfired to resolved");
    expect(t).not.toHaveAttribute("data-tone");
  });
  it("shows the RCA by section, beside the facts in the markup", async () => {
    await open();
    expect(within(panel("Root cause analysis")).getByRole("heading", { level: 3, name: "TL;DR" })).toBeInTheDocument();
    const side = document.querySelector(".detail-side")!, main = document.querySelector(".detail-main")!;
    expect(side.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe("the table of contents", () => {
  it("lists the panels the page has, with counts", async () => {
    await open();
    const toc = screen.getByRole("navigation", { name: "On this page" });
    expect(within(toc).getAllByRole("link").map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      ["Root cause analysis", "#rca"], ["Recent changes", "#changes"], ["Related alerts", "#related"], ["Remediation · 5", "#remediation"],
      ["On-call feedback · 1", "#feedback"], ["LLM usage", "#usage"], ["What the harness did", "#harness"],
    ]);
    for (const [, , id] of [["", "", "rca"], ["", "", "remediation"]]) expect(document.getElementById(id!)).not.toBeNull();
  });
  it("leaves out the panels an old row does not have", async () => {
    await open(incidentEmpty);
    const toc = screen.getByRole("navigation", { name: "On this page" });
    expect(within(toc).getAllByRole("link").map((a) => a.textContent)).toEqual(["Root cause analysis", "Remediation", "On-call feedback"]);
  });
  it("following an entry changes neither the path nor the data", async () => {
    const { seen, router } = await open();
    const before = seen.length, cached = JSON.stringify(queryClient.getQueryData(["incident", 112]));
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(within(screen.getByRole("navigation", { name: "On this page" })).getByRole("link", { name: "Remediation · 5" }));
    expect(router.state.location.pathname).toBe("/incidents/112");
    expect(router.state.location.search).toBe("");
    expect(seen).toHaveLength(before);
    expect(JSON.stringify(queryClient.getQueryData(["incident", 112]))).toBe(cached);
  });
});

describe("the harness is for developers", () => {
  it("a developer's page requests it and shows its panel", async () => {
    const { seen } = await open(incident, "developer");
    expect(await screen.findByRole("heading", { level: 2, name: "What the harness did" })).toBeInTheDocument();
    expect(seen.some((s) => s.path === "/incidents/112/harness")).toBe(true);
    expect(within(panel("What the harness did")).getByText("log-gap")).toBeInTheDocument();
    expect(within(panel("What the harness did")).getByText("6,120 chars")).toBeInTheDocument();
    expect(within(panel("What the harness did")).getByText("error")).toBeInTheDocument();
  });
  it("a read_only user's page makes no request for it, and has no panel and no entry", async () => {
    const { seen } = await open(incident, "read_only");
    expect(seen.some((s) => s.path.endsWith("/harness"))).toBe(false);
    expect(screen.queryByRole("heading", { name: "What the harness did" })).toBeNull();
    expect(screen.queryByRole("link", { name: "What the harness did" })).toBeNull();
  });
  it("a harness that fails to load fails inside its own panel, and the page stays", async () => {
    mockApi({
      "GET /auth/me": () => json(200, meOf({ role: "developer" })),
      "GET /incidents/112": () => json(200, incident),
      "GET /incidents/112/harness": () => apiError(503, "unavailable", "the trace could not be read"),
      "GET /incidents/open-count": () => json(200, openCount),
    });
    renderApp("/incidents/112");
    const alert = await within(await screen.findByRole("heading", { level: 2, name: "What the harness did" }).then((h) => h.closest("section")!)).findByRole("alert");
    expect(alert).toHaveTextContent("Could not load this.");
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1, name: incident.alertname })).toBeInTheDocument();
  });
  it("no events: no panel and no entry", async () => {
    mockApi({
      "GET /auth/me": () => json(200, meOf()),
      "GET /incidents/112": () => json(200, incident),
      "GET /incidents/112/harness": () => json(200, { items: [] }),
      "GET /incidents/open-count": () => json(200, openCount),
    });
    renderApp("/incidents/112");
    await screen.findByRole("heading", { level: 1, name: incident.alertname });
    await vi.waitFor(() => expect(screen.queryByRole("heading", { name: "What the harness did" })).toBeNull());
    expect(screen.queryByRole("link", { name: "What the harness did" })).toBeNull();
  });
});

describe("the verdict cell", () => {
  it("a verdict is a toned badge with its evidence, and the row takes its tone", async () => {
    await open();
    expect(verdictCell()).toHaveTextContent("unchangedthe alert still fires, 1/2 pods ready");
    expect(within(verdictCell()).getByText("unchanged")).toHaveAttribute("data-tone", "warning");
    expect(row()).toHaveAttribute("data-tone", "warning");
  });
  it("waiting for the PR", async () => {
    await open(withRem({ check: check({ status: "awaiting" }) }));
    expect(verdictCell()).toHaveTextContent("waiting for the PRverification starts once Flux runs the change");
    expect(row()).not.toHaveAttribute("data-tone");
  });
  it("not applied, with why", async () => {
    await open(withRem({ check: check({ status: "expired", detail: "the PR's change was never running" }) }));
    expect(verdictCell()).toHaveTextContent("not appliedthe PR's change was never running");
  });
  it("checking says when to look again, and the row has no tone while it is unfinished", async () => {
    await open(withRem({ check: check({}) }));
    expect(verdictCell()).toHaveTextContent("checkingnext check in 4m");
    expect(row()).not.toHaveAttribute("data-tone");
  });
  it("a check past its time says overdue instead of counting backwards", async () => {
    await open(withRem({ check: check({ due_at: ago(4 * MIN) }) }));
    expect(verdictCell()).toHaveTextContent("checkingcheck overdue");
  });
  it("a check that stopped without a verdict is not 'checking'", async () => {
    await open(withRem({ check: check({ status: "abandoned" }) }));
    expect(verdictCell()).toHaveTextContent("no verdict");
    expect(verdictCell()).not.toHaveTextContent("checking");
  });
  it("no check is a dash, and the row falls back to the status", async () => {
    await open(withRem({ status: "failed" }));
    expect(verdictCell()).toHaveTextContent("—");
    expect(row()).toHaveAttribute("data-tone", "critical");
  });
  it("inconclusive carries no tone", async () => {
    await open(withRem({ check: check({ status: "done", verdict: "inconclusive" }) }));
    expect(within(verdictCell()).getByText("inconclusive")).not.toHaveAttribute("data-tone");
    expect(row()).not.toHaveAttribute("data-tone");
  });
  it("a worse verdict tones the row critical over a green status", async () => {
    await open(withRem({ check: check({ status: "done", verdict: "worse" }) }));
    expect(row()).toHaveAttribute("data-tone", "critical");
    expect(within(row()).getByText("succeeded")).toHaveAttribute("data-tone", "ok");
  });
});

describe("the remediation table", () => {
  it("names the people, lists params as key = value, and links a result's URL", async () => {
    await open();
    const rows = document.querySelectorAll<HTMLElement>("#remediation tbody tr");
    expect(rows).toHaveLength(5);
    expect(within(rows[0]!).getByText("Alice Example")).toBeInTheDocument();
    expect(rows[0]!.querySelector("dl.kv")).toHaveTextContent(/^kinddeploymentnamespaceshopnameorders-api/);
    expect(within(rows[0]!).getByText("limits").nextSibling).toHaveTextContent('{"memory":"320Mi"}');
    expect(within(rows[1]!).getByText("U0BBBB222")).toBeInTheDocument();
    expect(within(rows[1]!).getByRole("link", { name: "https://git.example/shop/deploy/pull/18" })).toHaveAttribute("rel", "noreferrer noopener");
  });
  it("a result with a javascript: URL is text", async () => {
    await open(withRem({ result: "see javascript:alert(1) and https://ok.example/x" }));
    expect(screen.getAllByRole("link").filter((a) => a.getAttribute("href")?.startsWith("javascript"))).toHaveLength(0);
    expect(row()).toHaveTextContent("javascript:alert(1)");
    expect(within(row()).getByRole("link", { name: "https://ok.example/x" })).toBeInTheDocument();
  });
  it("a backup is said to be kept, and never shown", async () => {
    await open();
    expect(screen.getAllByText("The deleted object’s manifest is kept in the Slack thread and the database.")).toHaveLength(1);
  });
  it("params written by a model never crash the page: nesting, a long string, a key named constructor", async () => {
    const params = { constructor: { a: [1, { b: null }] }, long: "x".repeat(5000), __proto__x: "<b>t</b>" };
    await open(withRem({ params }));
    const kv = row().querySelector("dl.kv")!;
    expect(within(kv as HTMLElement).getByText("constructor")).toBeInTheDocument();
    expect(kv).toHaveTextContent('{"a":[1,{"b":null}]}');
    expect(kv.textContent).toContain("x".repeat(5000));
    expect(kv.querySelector("b")).toBeNull();
  });
  it("null params are an empty list, not a crash", async () => {
    await open(withRem({ params: null as never }));
    expect(row().querySelector("dl.kv")).toBeNull();
  });
});

describe("recent changes", () => {
  it("lists changes and commits, and says what was not read", async () => {
    await open();
    const p = panel("Recent changes");
    expect(within(p).getByText("spec-change rev 14 · orders-api.image registry.example/orders-api:1.8.0 → registry.example/orders-api:1.9.0")).toBeInTheDocument();
    expect(within(p).getByRole("link", { name: "4f1c2d3" })).toHaveAttribute("href", "https://git.example/shop/deploy/commit/4f1c2d3");
    expect(within(p).getByText("Not read: git history of HelmRelease/checkout-gateway: timed out")).toBeInTheDocument();
  });
  it("a commit URL with a javascript: scheme is text", async () => {
    const c = incident.changes!;
    await open({ ...incident, changes: { ...c, commits: [{ ...c.commits[0]!, url: "javascript:alert(1)" }] } });
    expect(within(panel("Recent changes")).queryByRole("link")).toBeNull();
    expect(within(panel("Recent changes")).getByText("4f1c2d3")).toBeInTheDocument();
  });
  it("nothing found is said, and nothing unread adds no line", async () => {
    await open({ ...incident, changes: { changes: [], commits: [], unread: [] } });
    expect(within(panel("Recent changes")).getByText("No changes found in the sources that were read.")).toBeInTheDocument();
    expect(within(panel("Recent changes")).queryByText(/Not read/)).toBeNull();
  });
  it("a change in the TypeScript shape, with no diff, still renders", async () => {
    const c = incident.changes!;
    await open({ ...incident, changes: { ...c, changes: [{ ...c.changes[0]!, diff: undefined as never, at: "not a date" }] } });
    expect(within(panel("Recent changes")).getByText("spec-change rev 14")).toBeInTheDocument();
  });
});

describe("related alerts, feedback and usage", () => {
  it("related alerts link to their pages, with their state", async () => {
    await open();
    const p = panel("Related alerts");
    expect(within(p).getByRole("link", { name: "HighErrorRate" })).toHaveAttribute("href", "/incidents/114");
    expect(within(p).getByText("checkout-gateway")).toBeInTheDocument();
    expect(within(p).getByText("firing")).toBeInTheDocument();
    expect(within(p).getByText("resolved")).toBeInTheDocument();
  });
  it("feedback is a row toned by its outcome", async () => {
    await open();
    expect(within(panel("On-call feedback")).getByText("Rolled back to 1.8.0")).toBeInTheDocument();
    expect(document.querySelector("#feedback tbody tr")).toHaveAttribute("data-tone", "ok");
  });
  it("usage lists each backend, with the unpriced and the silent ones said so", async () => {
    await open();
    const p = panel("LLM usage");
    expect(within(p).getByText("$0.42 on priced backends")).toBeInTheDocument();
    expect(within(p).getByText("not priced")).toBeInTheDocument();
    expect(within(p).getAllByText("not reported")).toHaveLength(2);
  });
});

describe("a row written by the TypeScript agent", () => {
  it("renders every section's empty state, with dashes, and no panel it has no data for", async () => {
    await open(incidentEmpty);
    expect(screen.getByText("No analysis recorded.")).toBeInTheDocument();
    expect(screen.getByText("No remediation proposed.")).toBeInTheDocument();
    expect(screen.getByText("No on-call feedback yet.")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /Recent changes|Related alerts|LLM usage|What the harness did/ })).toBeNull();
    expect(screen.getByText("Namespace").closest(".stat")).toHaveTextContent("—where it fired");
    expect(screen.getByText("Investigation").closest(".stat")).toHaveTextContent("—no model calls recorded");
    expect(screen.queryByRole("link", { name: /Slack|Jaeger|Postmortem/ })).toBeNull();
  });
});

describe("an incident that is not there", () => {
  it("an unknown id says so, with a way back", async () => {
    mockApi({
      "GET /auth/me": () => json(200, meOf()),
      "GET /incidents/999": () => apiError(404, "not_found", "no such incident"),
      "GET /incidents/open-count": () => json(200, openCount),
    });
    renderApp("/incidents/999");
    expect(await screen.findByText("No such incident.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to the incident list" })).toHaveAttribute("href", "/incidents");
  });
  it.each(["abc", "0", "-3", "1.5", "99999999999999999999"])("/incidents/%s says so without a request", async (id) => {
    const seen = api();
    renderApp(`/incidents/${id}`);
    expect(await screen.findByText("No such incident.")).toBeInTheDocument();
    expect(seen.some((s) => s.path.startsWith("/incidents/") && s.path !== "/incidents/open-count")).toBe(false);
  });
  it("a failed read says it could not load, and offers a retry", async () => {
    mockApi({
      "GET /auth/me": () => json(200, meOf()),
      "GET /incidents/112": () => apiError(503, "unavailable", "Postgres is down"),
      "GET /incidents/open-count": () => json(200, openCount),
    });
    renderApp("/incidents/112");
    expect(await screen.findByText("Could not load this.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});
