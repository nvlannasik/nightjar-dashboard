import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fmtWhen } from "../lib/format";
import { NOW, openCount } from "../test/fixtures";
import { threads, threadsEmpty } from "../test/memory";
import { apiError, json, meOf, mockApi, renderApp } from "../test/harness";

beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(NOW)); });
afterEach(() => vi.useRealTimers());

type Answer = typeof threads;
const api = (answer: () => Response = () => json(200, threads), role: "admin" | "developer" | "read_only" = "developer") =>
  mockApi({
    "GET /auth/me": () => json(200, meOf({ role })),
    "GET /incidents/open-count": () => json(200, openCount),
    "GET /memory/threads": answer,
  });
const h1 = () => screen.getByRole("heading", { level: 1 });
const open = async () => {
  renderApp("/memory/threads");
  await waitFor(() => expect(h1()).toHaveTextContent(/\S/));
};
const rows = () => screen.getAllByRole("link").filter((a) => a.classList.contains("nj-row"));
const lede = () => document.querySelector(".nj-scene__lede");
const of = (over: Partial<Answer>): Answer => ({ ...threads, ...over });

describe("the sentence", () => {
  it("says how many conversations the agent holds, and how long is left from the data", async () => {
    api();
    await open();
    expect(h1()).toHaveTextContent("The agent holds four conversations");
    expect(lede()).toHaveTextContent("The most time left is 21h 42m and the least is 25m");
    expect(document.title).toBe("Conversations · Nightjar");
  });
  it("one conversation is singular and has one time left", async () => {
    api(() => json(200, of({ items: [threads.items[0]!] })));
    await open();
    expect(h1()).toHaveTextContent("The agent holds one conversation");
    expect(lede()).toHaveTextContent("It has 21h 42m left");
  });
  it("none held by a conversation store is 'no conversation'", async () => {
    api(() => json(200, { ...threadsEmpty, in_memory: false }));
    await open();
    expect(h1()).toHaveTextContent("The agent holds no conversation");
  });
  it("none held by an agent that keeps them in its own memory is 'nothing is held by this process', which a restart explains", async () => {
    api(() => json(200, threadsEmpty));
    await open();
    expect(h1()).toHaveTextContent("Nothing is held by this process");
    expect(lede()).toHaveTextContent("lost when it restarts");
  });
  it("an agent that keeps them in its own memory says so over the rows too", async () => {
    api(() => json(200, of({ in_memory: true })));
    await open();
    expect(lede()).toHaveTextContent("lost when it restarts");
  });
  it("a list as long as the agent's bound may be cut and says so", async () => {
    const many = Array.from({ length: 100 }, (_, i) => ({ ...threads.items[0]!, thread_ts: `1797920640.${String(100000 + i)}` }));
    api(() => json(200, of({ items: many })));
    await open();
    expect(h1()).toHaveTextContent("The agent holds 100 or more conversations");
    expect(lede()).toHaveTextContent("newest 100");
  });
  it("no time known for any of them is said, not guessed", async () => {
    api(() => json(200, of({ items: threads.items.map((t) => ({ ...t, ttl_seconds: null })) })));
    await open();
    expect(lede()).toHaveTextContent("How long they are kept is not known");
  });
});

describe("the rows", () => {
  it("name the incident or say there is none, how many messages, which playbooks and how long is left", async () => {
    api();
    await open();
    const r = rows();
    expect(r).toHaveLength(4);
    expect(r[0]).toHaveAttribute("href", "/memory/threads/1797920640.104529");
    expect(within(r[0]!).getByText("High error rate")).toBeInTheDocument();
    expect(r[0]).toHaveTextContent("Incident #431, HighErrorRate, open");
    expect(r[0]).toHaveTextContent("12 messages");
    expect(r[0]).toHaveTextContent("high-error-rate, rca-format, service-unavailable, rollout-stuck, healthy-but-failing");
    expect(r[0]).toHaveTextContent("21h 42m left");
    expect(r[1]).toHaveTextContent("A question, no incident");
    expect(r[1]).toHaveTextContent("cluster-tour");
    expect(r[1]).toHaveTextContent("19h left");
    expect(r[2]).toHaveTextContent("Incident #429, KubernetesContainerOomKillerRepeatedly, resolved");
    expect(r[3]).toHaveTextContent("no playbook");
    expect(r[3]).toHaveTextContent("25 min left");
  });
  it("a thread with no incident says when it started, from its own timestamp", async () => {
    api();
    await open();
    expect(rows()[1]).toHaveTextContent(`Started ${fmtWhen("2026-12-22T04:00:00Z", new Date(NOW))}`);
  });
  it("one message is singular", async () => {
    api(() => json(200, of({ items: [{ ...threads.items[0]!, messages: 1 }] })));
    await open();
    expect(rows()[0]).toHaveTextContent("1 message");
    expect(rows()[0]).not.toHaveTextContent("1 messages");
  });
  it("no expiry is said only for an agent that keeps them in its own memory; otherwise the time is not known", async () => {
    api(() => json(200, of({ in_memory: true, items: [{ ...threads.items[0]!, ttl_seconds: null }] })));
    await open();
    expect(rows()[0]).toHaveTextContent("when the agent restarts");
    expect(rows()[0]).not.toHaveTextContent("not known");
  });
  it("a store that gave no time says it is not known, not 'no expiry'", async () => {
    api(() => json(200, of({ items: [{ ...threads.items[0]!, ttl_seconds: null }] })));
    await open();
    expect(rows()[0]).toHaveTextContent("time left not known");
    expect(rows()[0]).not.toHaveTextContent("when the agent restarts");
  });
  it("a time under a minute is said so", async () => {
    api(() => json(200, of({ items: [{ ...threads.items[0]!, ttl_seconds: 20 }] })));
    await open();
    expect(rows()[0]).toHaveTextContent("under a minute left");
  });
  it("names of 120 characters are shown whole, as names", async () => {
    const skill = "s".repeat(120);
    api(() => json(200, of({ items: [{ ...threads.items[0]!, skills: [skill], incident: { id: 5, alertname: "A".repeat(120), headline: null, severity: null, resolved: false } }] })));
    await open();
    expect(screen.getByText(skill, { exact: false })).toBeInTheDocument();
  });
});

describe("when it cannot be read, and who may open it", () => {
  it("a store that does not answer is said, not an empty list", async () => {
    api(() => apiError(503, "unavailable", "no conversation store"));
    renderApp("/memory/threads");
    expect(await screen.findByText("The conversations could not be read")).toBeInTheDocument();
    expect(screen.queryByText(/holds no conversation/)).toBeNull();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
  it("a reader gets the page that says so, and no request is sent", async () => {
    const seen = api(() => json(200, threads), "read_only");
    renderApp("/memory/threads");
    expect(await screen.findByText("Only developers and admins can open Conversations.")).toBeInTheDocument();
    expect(seen.filter((s) => s.path.startsWith("/memory"))).toEqual([]);
  });
  it("a thread of an incident with a headline is titled by it, its alert under it; an older agent's answer has none", async () => {
    const inc = threads.items[0]!.incident!;
    api(() => json(200, of({ items: [{ ...threads.items[0]!, incident: { ...inc, headline: "Orders fail <now>" } }, { ...threads.items[0]!, incident: { ...inc, headline: undefined } as never }] })));
    await open();
    expect(rows()[0]).toHaveTextContent("Orders fail <now>");
    expect(rows()[0]).toHaveTextContent(`Incident #${inc.id}, ${inc.alertname}`);
    expect(rows()[1]).toHaveTextContent("High error rate");
  });
});
