import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { queryClient } from "../api/queryClient";
import { incident, incidentEmpty, incidents, openCount } from "../test/fixtures";
import { merged, real } from "../test/incidents";
import { apiError, json, meOf, mockApi, renderApp } from "../test/harness";
import { ago, api, fixedClock, MIN, open, section } from "../test/incident";

fixedClock();

const above = () => document.querySelector<HTMLElement>(".nj-scene__above")!;
const way = () => [...document.querySelectorAll(".nj-way li")].map((li) => `${li.getAttribute("data-step")}|${li.querySelector("b")!.firstChild!.textContent}|${li.querySelector("span:not(.nj-sr)")?.textContent ?? ""}`);
const pane = () => within(screen.getByRole("complementary", { name: "Details" }));

describe("the night", () => {
  it("is the title, then what it is: how bad, which alert, where, for how long", async () => {
    await open();
    expect(document.title).toBe("Kubernetes container oom killer in shop · Nightjar");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Kubernetes container oom killer in shop");
    const a = within(above());
    expect(a.getByRole("img", { name: "Critical" })).toBeInTheDocument();
    expect(above()).toHaveTextContent("KubernetesContainerOomKillershopdevopen for 1h 5m");
  });
  it("names the cluster only where there is more than one, and always when that is not known", async () => {
    await open(incident, "admin", "/incidents/112", { "GET /incidents": () => json(200, { ...incidents, clusters: ["dev"] }) });
    expect(above()).not.toHaveTextContent("dev");
    cleanup();
    await open(incident, "admin", "/incidents/112", { "GET /incidents": () => apiError(503, "unavailable", "down") });
    expect(above()).toHaveTextContent("dev");
  });
  it("says how long it was open when resolved, and that the time runs from when it was recorded when it never was fired", async () => {
    await open({ ...incident, resolved_at: ago(10 * MIN) });
    expect(above()).toHaveTextContent("resolved after 55m");
    cleanup();
    await open({ ...incident, fired_at: null });
    expect(above()).toHaveTextContent("open for 40m, since it was recorded");
    cleanup();
    await open({ ...incident, fired_at: null, resolved_at: ago(10 * MIN) });
    expect(above()).toHaveTextContent("resolved 30m after it was recorded");
  });
  it("the lede is the first sentence of the TL;DR, and the section keeps the whole of it", async () => {
    await open();
    expect(document.querySelector(".nj-scene__lede")).toHaveTextContent(/^shop\/orders-api is OOMKilled every few minutes and drops the orders it holds in memory\.$/);
    expect(section("In short")).toHaveTextContent("Raise the memory limit of orders-api to 384Mi now.");
  });
  it("a real analysis: the lede is cut at 240 characters at a word, and the sections are all there", async () => {
    await open(real);
    const lede = document.querySelector(".nj-scene__lede")!.textContent!;
    expect(lede.length).toBeLessThanOrEqual(240);
    expect(lede).toMatch(/^shop\/checkout-gateway answers 504 for about one request in eight/);
    expect(lede).toMatch(/…$/);
    const heads = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(heads.slice(0, 9)).toEqual(["In short", "If nothing is done", "What to do", "Runbook", "Why it happens", "As the agent rated it", "What happened", "Evidence", "Ruled out"]);
    expect(within(section("Evidence")).getAllByRole("listitem")).toHaveLength(12);
    expect(within(section("Ruled out")).getAllByRole("listitem")).toHaveLength(6);
    expect(within(section("If nothing is done")).getAllByRole("listitem")).toHaveLength(5);
    expect(section("Why it happens").querySelectorAll(".nj-chain li")).toHaveLength(4);
    expect(section("Runbook").querySelectorAll(".nj-code")).toHaveLength(3);
    // every character the model wrote is on the page, but for the marks
    expect(section("Why it happens")).not.toHaveTextContent(/Symptom|Because/);
  });
  it("without an analysis it says that the investigation had no answer, and the way says so", async () => {
    await open({ ...incident, rca: "" });
    expect(document.querySelector(".nj-scene__lede")).toHaveTextContent("The investigation ended before it had an answer. The Slack thread has the run.");
    expect(way()[1]).toMatch(/^none\|No answer/);
    expect(screen.queryByRole("heading", { name: "In short" })).toBeNull();
  });
  it("shows the way: fired, the cause with its confidence, the fixes, and what is still to come", async () => {
    await open(real);
    expect(way()).toEqual(["done|Fired|03:00", "done|Cause found|03:24, high confidence", "none|No fix proposed|", "done|Resolved|04:36, after 1h 36m"]);
  });
  it("a merged alert says where it was handled, links there, and its way is fired, merged, resolved: the text the agent stores for it is no analysis", async () => {
    await open(merged);
    expect(document.querySelector(".nj-scene__lede")).toHaveTextContent("This alert is part of incident #301. Its investigation and any fix are recorded there.");
    expect(within(document.querySelector<HTMLElement>(".nj-scene__lede")!).getByRole("link", { name: "#301" })).toHaveAttribute("href", "/incidents/301");
    expect(way().map((w) => w.split("|")[1])).toEqual(["Fired", "Merged into #301", "Resolved"]);
    // the alert's own words, as text, and nothing said that is not so
    expect(section("The agent's note on this alert")).toHaveTextContent("Merged into the incident in this thread (same node).");
    expect(screen.queryByText("The agent posted the cause")).toBeNull();
    expect(screen.queryByText(/Cause found|No fix proposed/)).toBeNull();
    expect(screen.queryByRole("heading", { name: "In short" })).toBeNull();
  });
  it("a merged alert with no analysis at all is the same", async () => {
    await open(incidentEmpty);
    expect(way().map((w) => w.split("|")[1])).toEqual(["Recorded", "Merged into #112", "Resolved"]);
    expect(screen.queryByRole("heading", { name: "Fixes" })).toBeNull();
  });
  it("a row written by the TypeScript agent: dashes, no section it has no data for, no link it has no address for", async () => {
    await open({ ...incidentEmpty, parent_id: null });
    expect(pane().getByText("Namespace").nextSibling).toHaveTextContent("—");
    expect(pane().getByText("Confidence").nextSibling).toHaveTextContent("not rated");
    expect(pane().getByText("Model calls").nextSibling).toHaveTextContent("none recorded");
    expect(screen.queryByRole("heading", { name: /Fixes|What each model used|What the harness did/ })).toBeNull();
    expect(screen.queryByRole("link", { name: /Slack|Jaeger|Postmortem draft/ })).toBeNull();
    expect(way().map((w) => w.split("|")[1])).toEqual(["Recorded", "No answer", "No fix proposed", "Resolved"]);
  });
});

describe("the pane", () => {
  it("started, namespace, cluster, confidence, calls, tokens, cost, and who confirmed it", async () => {
    await open();
    const kv = Object.fromEntries([...document.querySelectorAll(".nj-aside .nj-kv > div")].map((r) => [r.querySelector("dt")!.textContent, r.querySelector("dd")!.textContent]));
    expect(kv).toEqual({ Started: "Today, 07:55", Namespace: "shop", Cluster: "dev", Confidence: "high", "Model calls": "11", Tokens: "243k, some not reported", Cost: "$0.42", "Confirmed by": "Alice Example U0AAAA111" });
  });
  it("a confidence of unknown is not rated", async () => {
    await open({ ...real, confidence: "unknown" });
    expect(pane().getByText("not rated")).toBeInTheDocument();
  });
  it("cost is left out when nothing is priced; a row never fired says Recorded", async () => {
    await open({ ...real, fired_at: null });
    expect(pane().queryByText("Cost")).toBeNull();
    expect(pane().getByText("Recorded")).toBeInTheDocument();
    expect(pane().queryByText("Confirmed by")).toBeNull();
  });
  it("the alerts that fired with it, linked, with their state", async () => {
    await open();
    const rel = section("Fired with it");
    expect(rel).toHaveAttribute("id", "related");
    expect(within(rel).getByRole("link", { name: /HighErrorRate/ })).toHaveAttribute("href", "/incidents/114");
    expect(within(rel).getByRole("link", { name: /HighErrorRate/ })).toHaveTextContent("open");
    expect(within(rel).getByRole("link", { name: /PodNotReady/ })).toHaveTextContent("resolved");
  });
  it("the thread, the trace and the draft: addresses that leave are safe, and the thread's is encoded", async () => {
    await open();
    const els = within(section("Elsewhere"));
    expect(els.getByRole("link", { name: /Slack thread/ })).toHaveAttribute("href", "https://slack.com/app_redirect?channel=C0EXAMPLE1&message_ts=1797900000.000100");
    expect(els.getByRole("link", { name: /Slack thread/ })).toHaveAttribute("rel", "noreferrer noopener");
    expect(els.getByRole("link", { name: /Slack thread/ })).toHaveAttribute("target", "_blank");
    expect(els.getByRole("link", { name: /Trace in Jaeger/ })).toHaveAttribute("href", incident.trace_url);
    expect(els.getByRole("link", { name: "Postmortem draft" })).toHaveAttribute("href", "/incidents/112/postmortem");
  });
  it("encodes the channel and the thread, so a & or # cannot add a parameter or a fragment", async () => {
    await open({ ...incident, slack: { channel: "C1&x=1", thread_ts: "1.0#frag" } });
    expect(within(section("Elsewhere")).getByRole("link", { name: /Slack thread/ })).toHaveAttribute("href", "https://slack.com/app_redirect?channel=C1%26x%3D1&message_ts=1.0%23frag");
  });
  it("a trace address that is not http(s) is no link", async () => {
    await open({ ...incident, trace_url: "javascript:alert(1)" });
    expect(screen.queryByRole("link", { name: /Trace in Jaeger/ })).toBeNull();
    expect(screen.queryByText("Trace in Jaeger")).toBeNull();
  });
  it("says how to reply while nobody confirmed what fixed it, and not after", async () => {
    await open(real);
    expect(pane().getByText("Reply in the Slack thread to record what actually fixed it.")).toBeInTheDocument();
    cleanup();
    await open();
    expect(pane().queryByText(/Reply in the Slack thread/)).toBeNull();
  });
  it("the alerts that fired with it say when, and that a time is the time it was recorded", async () => {
    await open();
    const rel = within(section("Fired with it"));
    expect(rel.getByRole("link", { name: /HighErrorRate/ })).toHaveTextContent("open, 08:27");
    expect(rel.getByRole("link", { name: /PodNotReady/ })).toHaveTextContent("resolved, recorded 08:24");
  });
  it("the times of what happened carry the exact instant", async () => {
    await open();
    expect(section("What happened").querySelector("time[title='2026-12-22 07:55Z']")).not.toBeNull();
  });
  it("On this page is a navigation, and the way has no current step once the incident is over", async () => {
    await open({ ...real });
    expect(screen.getByRole("navigation", { name: "On this page" })).toBeInTheDocument();
    expect(document.querySelector(".nj-way [aria-current]")).toBeNull();
    cleanup();
    await open();
    expect(document.querySelector(".nj-way [aria-current=step]")).not.toBeNull();
  });
  it("comes after the page in the markup, so on a phone it is at the end", async () => {
    await open();
    const page = document.querySelector(".nj-split > .nj-page")!, aside = document.querySelector(".nj-split > .nj-aside")!;
    expect(page.compareDocumentPosition(aside) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  it("on a phone the thread's link is also under the way when there is no block, and at the end of a block", async () => {
    await open(real);
    expect(document.querySelector(".nj-scene__foot .nj-only-phone a")).toHaveAttribute("href", expect.stringContaining("slack.com"));
    cleanup();
    await open({ ...incident, progress: { stage: "applying", until: null } });
    expect(document.querySelector(".nj-block .nj-only-phone a")).toHaveAttribute("href", expect.stringContaining("slack.com"));
    expect(document.querySelector(".nj-scene__foot")).toBeNull();
  });
});

describe("on this page", () => {
  const entries = () => within(section("On this page")).getAllByRole("link").map((a) => [a.textContent, a.getAttribute("href")]);
  it("lists the sections the page has, in its order, with counts, each pointing at an element that exists", async () => {
    await open(real);
    expect(entries()).toEqual([
      ["In short", "/incidents/301#in-short"], ["If nothing is done5", "/incidents/301#if-nothing-is-done"], ["What to do3", "/incidents/301#what-to-do"], ["Runbook3 steps", "/incidents/301#runbook"],
      ["Why it happens4", "/incidents/301#rca"], ["As the agent rated it", "/incidents/301#rating"], ["What happened", "/incidents/301#happened"], ["Evidence12", "/incidents/301#evidence"],
      ["Ruled out6", "/incidents/301#ruled-out"], ["What each model used", "/incidents/301#usage"],
    ]);
    for (const [, href] of entries()) expect(document.getElementById(href!.split("#")[1]!)).not.toBeNull();
  });
  it("the old addresses land on what took their place", async () => {
    await open(incident, "developer");
    await screen.findByRole("heading", { name: "What the harness did" });
    for (const id of ["rca", "changes", "feedback", "related", "remediation", "usage", "harness"]) expect(document.getElementById(id), `#${id}`).not.toBeNull();
  });
  it("following an entry changes neither the path nor the data", async () => {
    const { seen, router } = await open(real);
    const before = seen.length, cached = JSON.stringify(queryClient.getQueryData(["incident", 301]));
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(within(section("On this page")).getByRole("link", { name: /Evidence/ }));
    expect(router.state.location).toMatchObject({ pathname: "/incidents/301", search: "", hash: "#evidence" });
    expect(seen).toHaveLength(before);
    expect(JSON.stringify(queryClient.getQueryData(["incident", 301]))).toBe(cached);
  });
});

describe("the harness is for developers", () => {
  it("a developer's page requests it and shows its section", async () => {
    const { seen } = await open(incident, "developer");
    expect(await screen.findByRole("heading", { level: 2, name: "What the harness did" })).toBeInTheDocument();
    expect(seen.some((s) => s.path === "/incidents/112/harness")).toBe(true);
    const h = within(section("What the harness did"));
    expect(h.getByText("log-gap")).toBeInTheDocument();
    expect(h.getByText("6,120 chars")).toBeInTheDocument();
    expect(h.getByText("error")).toBeInTheDocument();
    expect(h.getAllByRole("columnheader").map((c) => c.textContent)).toEqual(["Run", "Event", "What"]);
  });
  it("a read_only user's page makes no request for it, and has no section and no entry", async () => {
    const { seen } = await open(incident, "read_only");
    expect(seen.some((s) => s.path.endsWith("/harness"))).toBe(false);
    expect(screen.queryByRole("heading", { name: "What the harness did" })).toBeNull();
    expect(screen.queryByRole("link", { name: /What the harness did/ })).toBeNull();
  });
  it("a harness that fails to load fails inside its own section, and the page stays", async () => {
    await open(incident, "developer", "/incidents/112", { "GET /incidents/112/harness": () => apiError(503, "unavailable", "the trace could not be read") });
    const alert = await within(section("What the harness did")).findByRole("alert");
    expect(alert).toHaveTextContent("What the harness did could not be read");
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
  });
  it("a tool's first line may break anywhere, and a run name stays on one line", async () => {
    await open(incident, "developer");
    const line = (await screen.findByText(/^\{"status":"success"/)) as HTMLElement;
    expect(line).toHaveClass("nj-first-line");
    expect(line.textContent).not.toMatch(/\s/);
    for (const r of await screen.findAllByText("sub-1", { selector: "#harness td *" })) expect(r).toHaveClass("nj-run");
  });
  it("a harness the API does not know (404), or with no events, is no section and no entry, and no failure", async () => {
    await open(incident, "developer", "/incidents/112", { "GET /incidents/112/harness": () => apiError(404, "not_found", "no trace") });
    await vi.waitFor(() => expect(queryClient.getQueryState(["incident", 112, "harness"])?.status).toBe("error"));
    expect(screen.queryByRole("heading", { name: "What the harness did" })).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    cleanup();
    await open(incident, "developer", "/incidents/112", { "GET /incidents/112/harness": () => json(200, { items: [] }) });
    await vi.waitFor(() => expect(queryClient.getQueryState(["incident", 112, "harness"])?.status).toBe("success"));
    expect(screen.queryByRole("heading", { name: "What the harness did" })).toBeNull();
  });
});

describe("an incident that is not there, or not readable", () => {
  it("an unknown number is the sleeping bird, with a way back", async () => {
    mockApi({
      "GET /auth/me": () => json(200, meOf()), "GET /incidents/9999": () => apiError(404, "not_found", "no such incident"),
      "GET /incidents/open-count": () => json(200, openCount), "GET /incidents": () => json(200, incidents),
    });
    renderApp("/incidents/9999");
    expect(await screen.findByRole("heading", { level: 1, name: "There is no incident #9999" })).toBeInTheDocument();
    expect(screen.getByText("It may have been removed, or the address has a typing mistake.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "All incidents" })).toHaveAttribute("href", "/incidents");
    expect(document.querySelector(".nj-perch__bird path[stroke]")).not.toBeNull();
  });
  it.each(["abc", "0", "-3", "1.5", "99999999999999999999"])("/incidents/%s says so without a request", async (id) => {
    const seen = api();
    renderApp(`/incidents/${id}`);
    expect(await screen.findByRole("heading", { level: 1, name: `There is no incident #${id}` })).toBeInTheDocument();
    expect(seen.some((s) => s.path.startsWith("/incidents/") && s.path !== "/incidents/open-count")).toBe(false);
  });
  it("a failed read says so, offers a retry, and keeps the crumbs", async () => {
    mockApi({ "GET /auth/me": () => json(200, meOf()), "GET /incidents/112": () => apiError(503, "unavailable", "Postgres is down"), "GET /incidents/open-count": () => json(200, openCount) });
    renderApp("/incidents/112");
    expect(await screen.findByRole("heading", { level: 1, name: "Incident #112 could not be read" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Breadcrumb" })).toHaveTextContent("Incidents/#112");
  });
  it("while it loads, the crumbs and the tab's title are there, and so are placeholders", async () => {
    mockApi({ "GET /auth/me": () => json(200, meOf()), "GET /incidents/112": () => new Promise<Response>(() => {}), "GET /incidents/open-count": () => json(200, openCount) });
    renderApp("/incidents/112");
    expect(await screen.findByRole("status", { name: "Loading the incident" })).toBeInTheDocument();
    expect(document.title).toBe("Incident #112 · Nightjar");
    const crumbs = within(screen.getByRole("navigation", { name: "Breadcrumb" }));
    expect(crumbs.getByRole("link", { name: "Incidents" })).toHaveAttribute("href", "/incidents");
    expect(crumbs.getByText("#112")).toHaveAttribute("aria-current", "page");
    expect(document.querySelectorAll(".nj-bone").length).toBeGreaterThan(2);
  });
});
