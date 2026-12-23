import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { queryClient } from "../api/queryClient";
import { incident, incidentEmpty, openCount } from "../test/fixtures";
import { apiError, json, meOf, mockApi, renderApp } from "../test/harness";
import { ago, api, MIN, open, panel, fixedClock } from "../test/incident";

fixedClock();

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
    expect(within(facts).getByText("Open for").closest(".stat")).toHaveTextContent("1h 5mstill firing");
    expect(within(facts).getByText("Namespace").closest(".stat")).toHaveTextContent("shopcluster dev");
    expect(within(facts).getByText("Confidence").closest(".stat")).not.toHaveAttribute("data-tone");
    expect(within(facts).getByText("Investigation").closest(".stat")).toHaveTextContent("11 calls243k tokens");
  });
  it("a resolved incident states its time to resolve, untoned", async () => {
    await open({ ...incident, resolved_at: ago(10 * MIN) });
    const t = screen.getByText("Time to resolve").closest(".stat")!;
    expect(t).toHaveTextContent("55mfired to resolved");
    expect(t).not.toHaveAttribute("data-tone");
  });
  it("with no recorded alert start, the figures say they run from when it was recorded", async () => {
    await open({ ...incident, fired_at: null });
    expect(screen.getByText("Open for").closest(".stat")).toHaveTextContent("40msince it was recorded");
    cleanup();
    await open({ ...incident, fired_at: null, resolved_at: ago(10 * MIN) });
    expect(screen.getByText("Time to resolve").closest(".stat")).toHaveTextContent("30mrecorded to resolved");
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
      ["Root cause analysis", "/incidents/112#rca"], ["Recent changes", "/incidents/112#changes"], ["Related alerts", "/incidents/112#related"], ["Remediation · 5", "/incidents/112#remediation"],
      ["On-call feedback · 1", "/incidents/112#feedback"], ["LLM usage", "/incidents/112#usage"], ["What the harness did", "/incidents/112#harness"],
    ]);
    // every entry points at a panel that is on the page
    for (const a of within(toc).getAllByRole("link")) expect(document.getElementById(a.getAttribute("href")!.split("#")[1]!)).not.toBeNull();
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
  it("a tool's first line may break anywhere: it carries the class the stylesheet keys on", async () => {
    await open(incident, "developer");
    const line = (await screen.findByText(/^\{"status":"success"/)) as HTMLElement;
    expect(line).toHaveClass("first-line");
    expect(line.textContent!.length).toBeGreaterThan(120);
    expect(line.textContent).not.toMatch(/\s/);
  });
  it("a run name stays on one line: 'sub-1' is never broken into 'sub-/1'", async () => {
    await open(incident, "developer");
    const runs = await screen.findAllByText("sub-1", { selector: "#harness td *" });
    expect(runs.length).toBeGreaterThan(0);
    runs.forEach((r) => expect(r).toHaveClass("run"));
  });
  it("a harness the API does not know (404) is no panel and no entry, and no failure", async () => {
    mockApi({
      "GET /auth/me": () => json(200, meOf({ role: "developer" })),
      "GET /incidents/112": () => json(200, incident),
      "GET /incidents/112/harness": () => apiError(404, "not_found", "no trace"),
      "GET /incidents/open-count": () => json(200, openCount),
    });
    renderApp("/incidents/112");
    await screen.findByRole("heading", { level: 1, name: incident.alertname });
    await vi.waitFor(() => expect(queryClient.getQueryState(["incident", 112, "harness"])?.status).toBe("error"));
    expect(screen.queryByRole("heading", { name: "What the harness did" })).toBeNull();
    expect(screen.queryByRole("link", { name: "What the harness did" })).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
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

describe("a row written by the TypeScript agent", () => {
  it("renders every section's empty state, with dashes, and no panel it has no data for", async () => {
    await open(incidentEmpty);
    expect(screen.getByText("No analysis recorded.")).toBeInTheDocument();
    expect(screen.getByText("No on-call feedback yet.")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /Recent changes|Related alerts|LLM usage|What the harness did/ })).toBeNull();
    expect(screen.getByText("Namespace").closest(".stat")).toHaveTextContent("—where it fired");
    expect(screen.getByText("Investigation").closest(".stat")).toHaveTextContent("—no model calls recorded");
    expect(screen.queryByRole("link", { name: /Slack|Jaeger|Postmortem draft/ })).toBeNull();
  });
});

describe("a merged alert", () => {
  it("is not described as investigated on its own: the remediation panel and the lifecycle say where it was handled", async () => {
    await open(incidentEmpty);
    expect(screen.queryByText("No remediation proposed.")).toBeNull();
    expect(within(panel("Remediation")).getByText("Handled in incident #112.")).toBeInTheDocument();
    expect(within(panel("Remediation")).getByRole("link", { name: "#112" })).toHaveAttribute("href", "/incidents/112");
    expect(within(screen.getByRole("list", { name: "Incident lifecycle" })).getByText("Handled in #112")).toBeInTheDocument();
  });
  it("an alert that is not merged and proposed nothing still says so", async () => {
    await open({ ...incidentEmpty, parent_id: null });
    expect(within(panel("Remediation")).getByText("No remediation proposed.")).toBeInTheDocument();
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
