import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { components } from "../api/schema";
import { NOW, openCount } from "../test/fixtures";
import { harnessGate, harnessGateNone, harnessGateNudge } from "../test/gates";
import { apiError, json, meOf, mockApi, renderApp } from "../test/harness";

beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(NOW)); });
afterEach(() => vi.useRealTimers());

const api = (answer: (name: string) => Response = () => json(200, harnessGate), role: "admin" | "developer" | "read_only" = "developer") =>
  mockApi({
    "GET /auth/me": () => json(200, meOf({ role })), "GET /incidents/open-count": () => json(200, openCount),
    "GET /harness/gates/iteration-ceiling": () => answer("iteration-ceiling"), "GET /harness/gates/log-gap": () => answer("log-gap"),
    "GET /harness/gates/deadline": () => answer("deadline"), "GET /harness/gates/nothing-of-the-kind": () => apiError(404, "not_found", "no such gate"),
  });
const h1 = () => screen.getByRole("heading", { level: 1 });
const open = async (path = "/harness/iteration-ceiling") => {
  renderApp(path);
  await waitFor(() => expect(h1()).toHaveTextContent(/\S/));
};
const rows = () => [...document.querySelectorAll<HTMLElement>(".nj-rows > li")];

describe("the sentence and the picture", () => {
  it("a check whose every outcome is a step says how often it stepped in, and is titled", async () => {
    api();
    await open();
    expect(h1()).toHaveTextContent("The step limit ended 19 runs in 30 days");
    expect(document.title).toBe("Step limit · Nightjar");
    expect(document.querySelector(".nj-scene__lede")).toHaveTextContent("Ends a run at its step limit, or a side investigation at its tool budget, and asks it to answer with what it has.");
  });
  it("one block for each time, a column for each day, no bird; the picture says the most, and the foot the two ends", async () => {
    api();
    await open();
    const units = document.querySelector(".nj-units")!;
    expect(units).toHaveAttribute("aria-label", "Times it stepped in per day over 30 days. The most was 4 on Mon 7 Dec 2026.");
    expect(units.children).toHaveLength(30);
    expect([...units.children].map((d) => d.querySelectorAll("i").length).reduce((a, b) => a + b, 0)).toBe(19);
    expect(document.querySelector(".nj-perch")).toHaveClass("nj-perch--wide");
    expect(document.querySelector(".nj-perch__bird")).toBeNull();
    expect(document.querySelector(".nj-scene__foot")).toHaveTextContent("Nov 23Dec 7: 4Days are in UTC.Dec 22");
  });
  it("a day with more than 32 says so in its tip, the foot says what a full column is, and every foot says the days are UTC", async () => {
    const daily = harnessGate.daily.map((d, i) => (i === 3 ? { ...d, count: 40 } : d));
    api(() => json(200, { ...harnessGate, daily }));
    await open();
    expect(document.querySelector(".nj-scene__foot")).toHaveTextContent("Days are in UTC. A full column is 32 or more.");
    expect(document.querySelectorAll(".nj-units > *")[3]!.querySelectorAll("i")).toHaveLength(32);
    await userEvent.hover(document.querySelectorAll(".nj-units > *")[3]!);
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Thu 26 Nov 2026: 40, and only 32 are drawn");
  });
  it("without a full day the foot only says the days are UTC", async () => {
    api();
    await open();
    expect(document.querySelector(".nj-scene__foot")).toHaveTextContent("Days are in UTC.");
    expect(document.querySelector(".nj-scene__foot")).not.toHaveTextContent("full column");
  });
  it("a check that also records what became of its nudges counts decisions, and says so; its days are not 'times it stepped in'", async () => {
    api(() => json(200, harnessGateNudge));
    await open("/harness/log-gap");
    expect(h1()).toHaveTextContent("19 decisions recorded in 30 days");
    expect(document.querySelector(".nj-scene__lede")).toHaveTextContent("what became of a nudge is a decision of its own");
    expect(document.querySelector(".nj-units")).toHaveAttribute("aria-label", expect.stringContaining("Decisions it made per day"));
  });
  it("a check with no decision in 30 days says so, and its picture says none", async () => {
    api(() => json(200, harnessGateNone));
    await open("/harness/deadline");
    expect(h1()).toHaveTextContent("Out of time made no decision in 30 days");
    expect(document.querySelector(".nj-units")).toHaveAttribute("aria-label", "Times it stepped in per day over 30 days: none.");
    expect(screen.getByText("This check has not recorded a decision yet")).toBeInTheDocument();
    expect([...document.querySelectorAll(".nj-scene__note")].map((n) => n.textContent)).toEqual(["Days are in UTC."]);
  });
});

describe("the last ones", () => {
  it("each has its incident by a link, or says there is none; its outcome in words; when; and the conversation", async () => {
    api();
    await open();
    const [a, b, c] = rows();
    expect(within(a!).getByRole("link", { name: "Incident #431" })).toHaveAttribute("href", "/incidents/431");
    expect(a).toHaveTextContent("told to answer with what they had");
    expect(within(a!).getByRole("link", { name: "Conversation" })).toHaveAttribute("href", "/memory/threads/1797920640.104529");
    expect(b).toHaveTextContent("A question, no incident");
    expect(within(b!).queryByRole("link", { name: /Incident/ })).toBeNull();
    expect(a!.querySelector("time")).toHaveAttribute("datetime", "2026-12-22T07:00:00.000Z");
    // a side investigation's thread: the conversation is its parent's, and the row says where it was
    expect(c).toHaveTextContent("in a side investigation");
    expect(c).toHaveTextContent("ended without a new answer");
    expect(within(c!).getByRole("link", { name: "Conversation" })).toHaveAttribute("href", "/memory/threads/1797919000.000200");
  });
  it("the events of one run stand together in one row: how many, how many in side investigations, one link, the time of the newest, the outcomes counted when they differ", async () => {
    const e = (ts: string, outcome: string, mins: number, detail = ""): components["schemas"]["GateEvent"] => ({ thread_ts: ts, outcome, detail, created_at: new Date(Date.parse(NOW) - mins * 60_000).toISOString(), incident_id: 47 });
    api(() => json(200, { ...harnessGate, events: [e("1797.5/sub-2", "exhausted", 5), e("1797.5/sub-1", "forced", 9), e("1797.5", "forced", 20), e("1797.5/sub-3", "forced", 30), e("1797.6", "forced", 90)] }));
    await open();
    expect(rows()).toHaveLength(2);
    const [run, lone] = rows();
    expect(run).toHaveTextContent("Incident #47, 4 times, 3 of them in side investigations");
    expect(run).toHaveTextContent("3 told to answer with what they had, 1 ended without a new answer");
    expect(within(run!).getAllByRole("link")).toHaveLength(2);
    expect(run!.querySelector("time")).toHaveAttribute("datetime", "2026-12-22T08:55:00.000Z");
    expect(lone).toHaveTextContent("Incident #47");
    expect(lone).not.toHaveTextContent("times");
  });
  it("a run whose every time was in a side investigation says both or all, one of several says a", async () => {
    const e = (ts: string, inc: number): components["schemas"]["GateEvent"] => ({ thread_ts: ts, outcome: "forced", detail: "", created_at: "2026-12-22T08:00:00Z", incident_id: inc });
    api(() => json(200, { ...harnessGate, events: [e("1.1/sub-1", 1), e("1.1/sub-2", 1), e("2.2/sub-1", 2), e("2.2/sub-2", 2), e("2.2/sub-3", 2), e("3.3", 3), e("3.3/sub-1", 3)] }));
    await open();
    const [two, three, mixed] = rows();
    expect(two).toHaveTextContent("Incident #1, 2 times, both in side investigations");
    expect(three).toHaveTextContent("Incident #2, 3 times, all in side investigations");
    expect(mixed).toHaveTextContent("Incident #3, 2 times, 1 of them in a side investigation");
  });
  it("one outcome in a run is said once, without a count, and a detail all of them share is shown once", async () => {
    const e = (ts: string, detail: string) => ({ thread_ts: ts, outcome: "nudge", detail, created_at: "2026-12-22T08:00:00Z", incident_id: null });
    api(() => json(200, { ...harnessGateNudge, events: [e("1.2", "after 3 tool round(s)"), e("1.2", "after 3 tool round(s)")] }));
    await open("/harness/log-gap");
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toHaveTextContent("A question, no incident, 2 times");
    expect(rows()[0]).toHaveTextContent("sent the model back for another round · after 3 tool round(s)");
    expect(rows()[0]).not.toHaveTextContent("2 sent");
  });
  it("a detail is text as it came, and an outcome the page does not know is shown as the agent names it", async () => {
    api(() => json(200, harnessGateNudge));
    await open("/harness/log-gap");
    const [run, odd] = rows();
    expect(run).toHaveTextContent("Incident #431, 2 times");
    expect(run).toHaveTextContent("1 sent the model back for another round, 1 used the new answer");
    expect(run).not.toHaveTextContent("·");
    expect(odd).toHaveTextContent(`oddity · d-${"x".repeat(110)}`);
    expect(odd!.querySelector("[translate=no]")).toHaveTextContent(`d-${"x".repeat(110)}`);
  });
  it("a text with markup in it is text", async () => {
    api(() => json(200, { ...harnessGate, events: [{ ...harnessGate.events[0]!, detail: "<img src=x onerror=alert(1)> **bold**" }] }));
    await open();
    expect(rows()[0]).toHaveTextContent("<img src=x onerror=alert(1)> **bold**");
    expect(document.querySelector("img")).toBeNull();
  });
  it("a full list says it is the newest hundred", async () => {
    const ev = (i: number): components["schemas"]["GateEvent"] => ({ thread_ts: `17979.${i}`, outcome: "forced", detail: "", created_at: "2026-12-21T00:00:00Z", incident_id: null });
    api(() => json(200, { ...harnessGate, events: Array.from({ length: 100 }, (_, i) => ev(i + 1)) }));
    await open();
    expect(screen.getByText("the newest 100 of them")).toBeInTheDocument();
  });
});

describe("an address that names no check, the read and the role", () => {
  it("a name the agent does not have is a page that says so, with the way back", async () => {
    api();
    renderApp("/harness/nothing-of-the-kind");
    expect(await screen.findByText("There is no check of that name.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to the harness" })).toHaveAttribute("href", "/harness");
    expect(document.title).toBe("Check not found · Nightjar");
  });
  it("an address that cannot be a name asks for nothing", async () => {
    const seen = api();
    renderApp("/harness/Not%20A%20Name");
    expect(await screen.findByText("There is no check of that name.")).toBeInTheDocument();
    expect(seen.filter((s) => s.path.startsWith("/harness"))).toEqual([]);
  });
  it("a read that failed says so, with a retry, and no figure", async () => {
    api(() => apiError(503, "unavailable", "the store did not answer"));
    renderApp("/harness/iteration-ceiling");
    expect(await screen.findByText("The check could not be read")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(document.querySelector(".nj-units")).toBeNull();
  });
  it("a reader gets the page that says so, and no request is sent", async () => {
    const seen = api(() => json(200, harnessGate), "read_only");
    renderApp("/harness/iteration-ceiling");
    expect(await screen.findByText("Only developers and admins can open Harness.")).toBeInTheDocument();
    expect(seen.filter((s) => s.path.startsWith("/harness"))).toEqual([]);
  });
});
