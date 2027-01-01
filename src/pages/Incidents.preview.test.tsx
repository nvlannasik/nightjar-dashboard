import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HEADLINE_MARKUP, incident, incidents, incidentRows, openCount } from "../test/fixtures";
import { apiError, json, meOf, mockApi } from "../test/harness";
import { proposed } from "../test/overviews";
import { readerInJakarta } from "../test/overview";
import { open, rowLinks } from "../test/list";
import { queryClient } from "../api/queryClient";

readerInJakarta();

/** The window is `px` wide for `(min-width: 1200px)`; the returned function moves it. */
function width(px: number) {
  const listeners = new Set<() => void>();
  let now = px;
  vi.stubGlobal("matchMedia", (q: string) => ({
    get matches() { return now >= 1200 && q.includes("1200"); }, media: q,
    addEventListener: (_: string, f: () => void) => listeners.add(f), removeEventListener: (_: string, f: () => void) => listeners.delete(f),
  }));
  return (to: number) => { now = to; act(() => listeners.forEach((f) => f())); };
}

const detail = (id: number, over: Record<string, unknown> = {}) => ({ ...incident, ...incidentRows.find((r) => r.id === id)!, ...over });
function api(details: Record<number, () => Response> = {}) {
  const asked: number[] = [];
  const route = (id: number, d: () => Response = () => json(200, detail(id))) => [`GET /incidents/${id}`, () => { asked.push(id); return d(); }] as const;
  mockApi({
    "GET /auth/me": () => json(200, meOf()),
    "GET /incidents": () => json(200, incidents),
    "GET /incidents/open-count": () => json(200, openCount),
    ...Object.fromEntries(incidentRows.map((r) => route(r.id, details[r.id]))),
  });
  return asked;
}
const aside = () => screen.getByRole("complementary", { name: "Preview" });
const current = () => document.querySelectorAll("a.nj-row[aria-current=true]");
// The real timers run the queries; the 120 ms is waited for with them.
const rest = () => new Promise((r) => setTimeout(r, 200));

describe("the preview", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("is not drawn and asks for nothing below 1200px", async () => {
    const asked = api();
    width(1199);
    await open("/incidents");
    await screen.findByText(/^Showing/);
    expect(screen.queryByRole("complementary", { name: "Preview" })).toBeNull();
    expect(current()).toHaveLength(0);
    await userEvent.hover(rowLinks()[1]!);
    await rest();
    expect(asked).toEqual([]);
  });
  it("from 1200px it shows the first row at once, marks it, and reads its detail once", async () => {
    const asked = api();
    width(1440);
    await open("/incidents");
    await screen.findByText(/^Showing/);
    const p = within(aside());
    expect(p.getByRole("heading", { level: 2, name: "Kubernetes container oom killer in shop" })).toBeInTheDocument();
    expect(p.getByText("KubernetesContainerOomKiller, shop")).toBeInTheDocument();
    expect(p.getByText("Symptom: shop/orders-api-7c9f4b6d8-x2k4p is restarting, last exit code 137. Because: the container is OOMKilled at its 256Mi limit.")).toBeInTheDocument();
    expect(p.getByRole("link", { name: "Open the incident" })).toHaveAttribute("href", "/incidents/112");
    expect(await p.findByRole("link", { name: /Slack thread/ })).toHaveAttribute("href", expect.stringContaining("slack.com/app_redirect?channel=C0EXAMPLE1"));
    expect(current()).toHaveLength(1);
    expect(rowLinks()[0]).toHaveAttribute("aria-current", "true");
    expect(asked).toEqual([112]);
  });
  it("once the detail is there the cause is the page's own sentence (the first of the TL;DR), not the stored chain", async () => {
    api();
    width(1440);
    await open("/incidents");
    await screen.findByText(/^Showing/);
    const p = within(aside());
    await p.findByRole("link", { name: /Slack thread/ });
    expect(p.getByText(/^shop\/orders-api is OOMKilled every few minutes and drops the orders it holds in memory\.$/)).toBeInTheDocument();
    expect(p.queryByText(/^Symptom:/)).toBeNull();
  });
  it("under its text it shows what happened, the newest six, in time order, once the detail is there", async () => {
    api();
    width(1440);
    await open("/incidents");
    await screen.findByText(/^Showing/);
    const p = within(aside());
    await p.findByRole("link", { name: /Slack thread/ });
    const items = [...aside().querySelectorAll<HTMLElement>(".nj-events li:not(.nj-marker)")];
    expect(items).toHaveLength(6);
    const times = items.flatMap((li) => li.querySelector("time")!.getAttribute("datetime") ?? []);
    expect(times).toEqual([...times].sort());
    // the last is the rejection of the fix proposed 3 minutes ago: it has no time of its own and stands after its proposal
    expect(items.at(-1)).toHaveTextContent("rejected fix 5");
    expect(items.at(-2)).toHaveTextContent("The agent proposed fix 5");
    expect(p.queryByText("deployment/storefront was restarted")).toBeNull();
  });
  it("follows the pointer after 120 ms of rest, not before, and asks for the rows it rested on only", async () => {
    const asked = api();
    width(1440);
    await open("/incidents");
    await screen.findByText(/^Showing/);
    await screen.findByRole("link", { name: /Slack thread/ });
    for (const r of [1, 2, 3, 4, 5]) fireEvent.mouseEnter(rowLinks()[r]!);
    expect(rowLinks()[0]).toHaveAttribute("aria-current", "true");
    await waitFor(() => expect(rowLinks()[5]).toHaveAttribute("aria-current", "true"));
    expect(current()).toHaveLength(1);
    expect(within(aside()).getByRole("heading", { level: 2, name: HEADLINE_MARKUP })).toBeTruthy();
    await waitFor(() => expect(asked).toEqual([112, 107]));
  });
  it("the focus does the same, and leaving the list keeps the last one", async () => {
    const asked = api();
    width(1440);
    await open("/incidents");
    await screen.findByText(/^Showing/);
    rowLinks()[2]!.focus();
    await waitFor(() => expect(rowLinks()[2]).toHaveAttribute("aria-current", "true"));
    await userEvent.unhover(rowLinks()[2]!);
    (document.activeElement as HTMLElement).blur();
    await rest();
    expect(rowLinks()[2]).toHaveAttribute("aria-current", "true");
    expect(asked).toContain(110);
  });
  it("a row seen again is not read again", async () => {
    const asked = api();
    width(1440);
    await open("/incidents");
    await screen.findByText(/^Showing/);
    fireEvent.mouseEnter(rowLinks()[1]!);
    await waitFor(() => expect(rowLinks()[1]).toHaveAttribute("aria-current", "true"));
    fireEvent.mouseEnter(rowLinks()[0]!);
    await waitFor(() => expect(rowLinks()[0]).toHaveAttribute("aria-current", "true"));
    await rest();
    expect(asked.filter((id) => id === 112)).toHaveLength(1);
  });
  it("a window made narrower drops it, wider brings it back", async () => {
    api();
    const move = width(1440);
    await open("/incidents");
    await screen.findByRole("complementary", { name: "Preview" });
    move(1000);
    await waitFor(() => expect(screen.queryByRole("complementary", { name: "Preview" })).toBeNull());
    expect(current()).toHaveLength(0);
    move(1300);
    expect(await screen.findByRole("complementary", { name: "Preview" })).toBeInTheDocument();
  });
  it("while the detail loads, the head stands with a placeholder for the block and the thread; the decision then fills it", async () => {
    let release = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    mockApi({
      "GET /auth/me": () => json(200, meOf()),
      "GET /incidents": () => json(200, { ...incidents, items: [{ ...incidentRows[0]!, progress: { stage: "needs_you", until: "2026-12-22T09:10:00Z" } }, ...incidentRows.slice(1)] }),
      "GET /incidents/open-count": () => json(200, openCount),
      "GET /incidents/112": async () => { await gate; return json(200, { ...proposed, id: 112 }); },
    });
    width(1440);
    await open("/incidents");
    await screen.findByText(/^Showing/);
    expect(within(aside()).getByRole("heading", { level: 2 })).toBeInTheDocument();
    expect(aside().querySelectorAll(".nj-bone").length).toBeGreaterThanOrEqual(3);
    release();
    expect(await within(aside()).findByText("Change the memory limit of orders-api from 256Mi to 384Mi")).toBeInTheDocument();
    expect(aside().querySelector(".nj-block--small.nj-block--needs")).not.toBeNull();
    expect(aside().querySelectorAll(".nj-bone")).toHaveLength(0);
  });
  it("a read that fails says so and still leads to the incident", async () => {
    api({ 112: () => apiError(503, "unavailable", "down") });
    width(1440);
    await open("/incidents");
    await screen.findByText(/^Showing/);
    expect(await within(aside()).findByRole("alert")).toHaveTextContent("This incident could not be read.");
    expect(within(aside()).getByRole("link", { name: "Open the incident" })).toHaveAttribute("href", "/incidents/112");
    expect(within(aside()).queryByRole("link", { name: /Slack/ })).toBeNull();
  });
  it("a row with no decision has no block", async () => {
    api();
    width(1440);
    await open("/incidents?page=1");
    await screen.findByText(/^Showing/);
    fireEvent.mouseEnter(rowLinks()[3]!);
    await waitFor(() => expect(rowLinks()[3]).toHaveAttribute("aria-current", "true"));
    await within(aside()).findByRole("link", { name: /Slack/ });
    expect(aside().querySelector(".nj-block")).toBeNull();
  });
  it.each([["checking", "Checking the fix", "3 min left"], ["not_held", "The fix needs a look", ""]] as const)("a decision %s has the small block, its state in visible words", async (stage, title, meta) => {
    mockApi({
      "GET /auth/me": () => json(200, meOf()),
      "GET /incidents": () => json(200, { ...incidents, items: [{ ...incidentRows[0]!, progress: { stage, until: "2026-12-22T09:03:00Z" } }, ...incidentRows.slice(1)] }),
      "GET /incidents/open-count": () => json(200, openCount),
      "GET /incidents/112": () => json(200, { ...proposed, id: 112 }),
    });
    width(1440);
    await open("/incidents");
    await screen.findByText(/^Showing/);
    expect(await within(aside()).findByText("Change the memory limit of orders-api from 256Mi to 384Mi")).toBeInTheDocument();
    expect(aside().querySelector(".nj-block--small.nj-block--" + (stage === "checking" ? "working" : "failed"))).not.toBeNull();
    const kind = aside().querySelector(".nj-block__kind")!;
    expect(kind).not.toHaveClass("nj-sr");
    expect(kind).toHaveTextContent(new RegExp(`^${title}`));
    expect(kind).toHaveTextContent(new RegExp(meta));
    expect(within(aside()).queryByRole("link", { name: "Review the fix" })).toBeNull();
  });
  it("a waiting decision says it in words, how long is left, what it does, and has the button", async () => {
    mockApi({
      "GET /auth/me": () => json(200, meOf()),
      "GET /incidents": () => json(200, { ...incidents, items: [{ ...incidentRows[0]!, progress: { stage: "needs_you", until: "2026-12-22T09:11:00Z" } }, ...incidentRows.slice(1)] }),
      "GET /incidents/open-count": () => json(200, openCount),
      "GET /incidents/112": () => json(200, { ...proposed, id: 112 }),
    });
    width(1440);
    await open("/incidents");
    await screen.findByText(/^Showing/);
    await within(aside()).findByText("Change the memory limit of orders-api from 256Mi to 384Mi");
    const kind = aside().querySelector(".nj-block__kind")!;
    expect(kind).not.toHaveClass("nj-sr");
    expect(kind).toHaveTextContent("Needs your approval");
    expect(kind).toHaveTextContent("11 minutes left");
    expect(within(aside()).getByRole("link", { name: "Review the fix" })).toHaveAttribute("href", "/incidents/112");
    // The block leads there with its own button: the pane's own is the quieter one.
    expect(within(aside()).getByRole("link", { name: "Open the incident" })).toHaveClass("nj-btn--secondary");
  });
  it("with no proposal on record the block says only its state, not the title again", async () => {
    mockApi({
      "GET /auth/me": () => json(200, meOf()),
      "GET /incidents": () => json(200, { ...incidents, items: [{ ...incidentRows[0]!, progress: { stage: "needs_you", until: "2026-12-22T09:11:00Z" } }, ...incidentRows.slice(1)] }),
      "GET /incidents/open-count": () => json(200, openCount),
      "GET /incidents/112": () => json(200, { ...proposed, id: 112, remediations: [] }),
    });
    width(1440);
    await open("/incidents");
    await screen.findByText(/^Showing/);
    await waitFor(() => expect(aside().querySelectorAll(".nj-bone")).toHaveLength(0));
    const block = aside().querySelector(".nj-block")!;
    expect(block.querySelector(".nj-block__what")).toBeNull();
    expect(block).toHaveTextContent("Needs your approval");
    expect(within(block as HTMLElement).queryByText("Kubernetes container oom killer in shop")).toBeNull();
  });
  it("a pointer that only crossed a row, or a focus that passed it, chooses nothing and asks for nothing", async () => {
    const asked = api();
    width(1440);
    await open("/incidents");
    await screen.findByText(/^Showing/);
    await waitFor(() => expect(asked).toEqual([112]));
    fireEvent.mouseEnter(rowLinks()[3]!);
    fireEvent.mouseLeave(rowLinks()[3]!);
    rowLinks()[4]!.focus();
    rowLinks()[4]!.blur();
    await rest();
    expect(rowLinks()[0]).toHaveAttribute("aria-current", "true");
    expect(current()).toHaveLength(1);
    expect(asked).toEqual([112]);
  });
  it("reads the detail again when it is older than its row, however it got there", async () => {
    let calls = 0;
    mockApi({
      "GET /auth/me": () => json(200, meOf()),
      "GET /incidents": () => json(200, { ...incidents, items: [{ ...incidentRows[0]!, progress: { stage: "checking", until: "2026-12-22T09:03:00Z" } }, ...incidentRows.slice(1)] }),
      "GET /incidents/open-count": () => json(200, openCount),
      "GET /incidents/112": () => json(200, { ...proposed, id: 112, progress: calls++ === 0 ? { stage: "needs_you", until: null } : { stage: "checking", until: "2026-12-22T09:03:00Z" } }),
    });
    width(1440);
    await open("/incidents");
    await screen.findByText(/^Showing/);
    await waitFor(() => expect(calls).toBe(2));
    await rest();
    expect(calls).toBe(2);
  });
  it("reads the detail again when the list's refresh changed the row's words", async () => {
    let stage = "needs_you";
    const asked: string[] = [];
    mockApi({
      "GET /auth/me": () => json(200, meOf()),
      "GET /incidents": () => json(200, { ...incidents, items: [{ ...incidentRows[0]!, progress: { stage, until: "2026-12-22T09:10:00Z" } }, ...incidentRows.slice(1)] }),
      "GET /incidents/open-count": () => json(200, openCount),
      "GET /incidents/112": () => { asked.push(stage); return json(200, { ...proposed, id: 112 }); },
    });
    width(1440);
    await open("/incidents");
    await screen.findByText(/^Showing/);
    await within(aside()).findByRole("link", { name: "Open the incident" });
    await waitFor(() => expect(asked).toEqual(["needs_you"]));
    await queryClient.refetchQueries({ queryKey: ["incidents"] });
    await rest();
    expect(asked).toEqual(["needs_you"]);
    stage = "checking";
    await queryClient.refetchQueries({ queryKey: ["incidents"] });
    await waitFor(() => expect(asked).toEqual(["needs_you", "checking"]));
  });
});
