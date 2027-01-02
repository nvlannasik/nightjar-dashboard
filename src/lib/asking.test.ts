import { describe, expect, it } from "vitest";
import type { components } from "../api/schema";
import { GONE, judge, MAYBE, nextSent, NOT_POSTED, SENDING, STILL, type Input } from "./asking";

type Q = components["schemas"]["AskedQuestion"];
const T0 = Date.parse("2026-12-22T09:00:00Z");
const MIN = 60_000;
const q = (o: Partial<Q> = {}): Q => ({ id: "q-1", by: "alice", text: "why?", asked_at: new Date(T0).toISOString(), status: "open", answer: null, warning: null, ended_at: null, ...o });
const sent = { id: "q-1", text: "why?" };
const run = (o: Partial<Input> = {}) => judge({ q: null, me: "alice", sent: null, text: "", posting: false, fresh: true, lost: false, seen: null, at: T0, ...o });
const READING = "The agent is reading. The answer comes here and in the Slack thread.";

describe("rule 1: mine and open, answered or failed is settled", () => {
  it.each(["open", "answered", "failed"] as const)("%s: sent goes, the line is the question's own", (status) => {
    const v = run({ q: q({ status, answer: status === "answered" ? "Yes." : null }), sent, text: "why?" });
    expect(v.settled).toBe(true);
    expect(v.line).toBe({ open: READING, answered: "The agent answered.", failed: "The agent ended without an answer. Look in the Slack thread." }[status]);
    expect(v.bad).toBe(false);
  });
  it("the field is emptied only if it still holds the sent text, trimmed", () => {
    const at = (text: string) => run({ q: q(), sent, text }).clear;
    expect(at("why?")).toBe(true);
    expect(at("  why?\n")).toBe(true);
    expect(at("something else")).toBe(false);
    expect(at("")).toBe(false);
  });
});

describe("rule 2 and 3: mine and posting, mine and not posted", () => {
  it("posting says Sending and stays unsettled, and the reading goes on", () => {
    const v = run({ q: q({ status: "posting" }), sent });
    expect(v).toMatchObject({ line: SENDING, settled: false, poll: true, bad: false });
  });
  it("not_posted says nothing was sent, keeps sent, stops reading, and gives an empty field its text back", () => {
    const v = run({ q: q({ status: "not_posted" }), sent, text: "  " });
    expect(v).toMatchObject({ line: NOT_POSTED, bad: true, settled: false, restore: true, poll: false });
    expect(run({ q: q({ status: "not_posted" }), sent, text: "another" }).restore).toBe(false);
  });
});

describe("rule 4: sent and not mine, in a read that began after the POST", () => {
  it.each([
    ["another question's id, over", q({ id: "q-9", status: "answered", answer: "x" })],
    ["the same id from somebody else, over", q({ by: "bob", status: "answered", answer: "x" })],
    ["nothing at all (a restart, or the question was never taken)", null],
  ])("%s: one sentence, sent and text stay, no more reading for it", (_n, read) => {
    const v = run({ q: read, sent, text: "why?" });
    expect(v).toMatchObject({ line: MAYBE, bad: true, settled: false, clear: false, restore: false, poll: false });
  });
  it("a read that began before the POST was over says nothing of it: still Sending, and reads again", () => {
    expect(run({ q: q({ id: "q-9" }), sent, fresh: false })).toMatchObject({ line: SENDING, poll: true, bad: false });
    expect(run({ q: null, sent, fresh: false })).toMatchObject({ line: SENDING, poll: true });
  });
  it("somebody else's open question does not hide the sentence, and is still followed", () => {
    expect(run({ q: q({ id: "q-9", by: "bob" }), sent })).toMatchObject({ line: MAYBE, poll: true });
  });
});

describe("what the random sequences found", () => {
  it("an old not_posted of mine is judged by no read that began before the POST: Sending, and reading goes on (the repeat may stand in the thread)", () => {
    expect(run({ q: q({ status: "not_posted" }), sent, fresh: false })).toMatchObject({ line: SENDING, bad: false, restore: false, poll: true });
    expect(run({ q: q({ status: "not_posted" }), sent, fresh: true })).toMatchObject({ line: NOT_POSTED, bad: true });
  });
  it("the POST was lost and no read has come: the sentence of rule 4, and reading goes on", () => {
    expect(run({ q: null, sent, fresh: false, lost: true })).toMatchObject({ line: MAYBE, bad: true, poll: true });
    expect(run({ q: q({ id: "q-9", by: "bob" }), sent, fresh: false, lost: true })).toMatchObject({ line: MAYBE, bad: true, poll: true });
  });
  it("unless the last read shows mine posting", () => {
    expect(run({ q: q({ status: "posting" }), sent, fresh: false, lost: true })).toMatchObject({ line: SENDING, bad: false, poll: true });
  });
  it("a read during the POST that already showed mine open, answered or failed settles it, lost or not", () => {
    for (const status of ["open", "answered", "failed"] as const) {
      expect(run({ q: q({ status }), sent, fresh: false, lost: true, text: "why?" })).toMatchObject({ settled: true, clear: true, bad: false });
    }
  });
  it("a POST that was answered, with no read yet, is still Sending", () => {
    expect(run({ q: null, sent, fresh: false, lost: false })).toMatchObject({ line: SENDING, poll: true });
  });
  it("while the POST runs it is Sending, lost or not", () => {
    expect(run({ q: null, sent, posting: true, lost: true }).line).toBe(SENDING);
  });
});

describe("rule 5: without sent, the status of the question, whoever asked", () => {
  it.each([
    [q({ status: "posting", by: "bob" }), SENDING],
    [q({ by: "bob" }), READING],
    [q({ by: "bob", answer: "Half." }), "The agent is finishing."],
    [q({ by: "bob", status: "answered", answer: "Yes." }), "The agent answered."],
    [q({ by: "bob", status: "failed" }), "The agent ended without an answer. Look in the Slack thread."],
    [q({ by: "bob", status: "not_posted" }), ""],
    [null, ""],
  ])("%#", (read, line) => {
    expect(run({ q: read }).line).toBe(line);
  });
  it("a status this page does not know says nothing and is not followed", () => {
    expect(run({ q: q({ status: "later" as Q["status"] }) })).toMatchObject({ line: "", poll: false });
  });
});

describe("rule 6: a question this page saw open", () => {
  const seen = { id: "q-1", since: T0, stopped: false };
  it("now null: the agent does not remember it", () => {
    expect(run({ q: null, seen })).toMatchObject({ line: GONE, seen });
  });
  it("another id in its place: nothing about the old one, the new one's state", () => {
    const v = run({ q: q({ id: "q-2", by: "bob", status: "answered", answer: "x" }), seen });
    expect(v).toMatchObject({ line: "The agent answered.", seen: null });
    expect(run({ q: q({ id: "q-2", by: "bob" }), seen }).seen).toEqual({ id: "q-2", since: T0, stopped: false });
  });
  it("one this page never saw open is forgotten without a word", () => {
    expect(run({ q: null }).line).toBe("");
  });
  it("answered in a hidden tab, then somebody else's: each read says its own", () => {
    const first = run({ q: q({ status: "answered", answer: "Yes." }), seen });
    expect(first).toMatchObject({ line: "The agent answered.", seen: { id: "q-1", over: true } });
    const next = run({ q: q({ id: "q-2", by: "bob" }), seen: first.seen, at: T0 + 10 * MIN });
    expect(next).toMatchObject({ line: READING, seen: { id: "q-2", since: T0 + 10 * MIN } });
    expect(next.seen?.over).toBeUndefined();
  });
  it("forgotten after an hour, seen open in a hidden tab: says so; seen answered: says nothing", () => {
    expect(run({ q: null, seen }).line).toBe(GONE);
    expect(run({ q: null, seen: run({ q: q({ status: "answered", answer: "x" }), seen }).seen }).line).toBe("");
  });
  it("over is marked for the question this page followed, failed too, and for no other", () => {
    expect(run({ q: q({ status: "failed" }), seen }).seen?.over).toBe(true);
    expect(run({ q: q({ status: "answered", answer: "x" }) }).seen).toBeNull();
    expect(run({ q: q({ id: "q-2", status: "answered", answer: "x" }), seen }).seen).toBeNull();
  });
});

describe("rule 7: while the POST runs", () => {
  it.each([null, q({ status: "answered", answer: "x" }), q({ id: "q-9", by: "bob" }), q({ status: "not_posted" })])("Sending, whatever the question says (%#)", (read) => {
    expect(run({ q: read, sent, posting: true })).toMatchObject({ line: SENDING, settled: false, clear: false, restore: false, bad: false });
  });
  it("words typed meanwhile are not a sent question's text: nothing is cleared", () => {
    expect(run({ q: q(), sent, text: "different", posting: true }).clear).toBe(false);
  });
});

describe("five minutes, from the page's first sight of the question", () => {
  const first = run({ q: q(), at: T0 + 7 * MIN, seen: null });
  it("counts from the read that first saw it open, not from asked_at, and asks for one last read at the end", () => {
    expect(first.seen).toEqual({ id: "q-1", since: T0 + 7 * MIN, stopped: false });
    expect(first.deadline).toBe(T0 + 12 * MIN);
    expect(first.line).toBe(READING);
  });
  it("a browser clock ten minutes ahead (asked_at in the page's future or past) changes nothing", () => {
    for (const asked_at of [new Date(T0 + 10 * MIN).toISOString(), new Date(T0 - 10 * MIN).toISOString()]) {
      const v = run({ q: q({ asked_at }), at: T0 });
      expect(v).toMatchObject({ deadline: T0 + 5 * MIN, line: READING });
      expect(v.seen?.stopped).toBe(false);
    }
  });
  const seen = { id: "q-1", since: T0, stopped: false };
  it("a read before the end goes on; the first read at or after it, still open without an answer, stops", () => {
    expect(run({ q: q(), seen, at: T0 + 5 * MIN - 1 })).toMatchObject({ line: READING, poll: true, deadline: T0 + 5 * MIN });
    expect(run({ q: q(), seen, at: T0 + 5 * MIN })).toMatchObject({ line: STILL, poll: false, deadline: null, seen: { stopped: true } });
  });
  it("a last read that finds an answer does not stop, and an answer is followed however long it takes", () => {
    const v = run({ q: q({ answer: "Half." }), seen, at: T0 + 6 * MIN });
    expect(v).toMatchObject({ line: "The agent is finishing.", poll: true, deadline: null });
    expect(v.seen?.stopped).toBe(false);
    expect(run({ q: q({ answer: "Half." }), seen, at: T0 + 90 * MIN }).poll).toBe(true);
  });
  it("a last read that fails is no read: the page has not moved on, and the next one that lands after the end stops", () => {
    expect(run({ q: q(), seen, at: T0 + 4 * MIN })).toMatchObject({ poll: true });
    expect(run({ q: q(), seen, at: T0 + 5 * MIN + 3000 }).line).toBe(STILL);
  });
  it("stopped, and a read that comes when the page is seen again says an answer is there: it counts", () => {
    const stopped = { ...seen, stopped: true };
    expect(run({ q: q(), seen: stopped, at: T0 + 20 * MIN })).toMatchObject({ line: STILL, poll: false });
    expect(run({ q: q({ answer: "Here." }), seen: stopped, at: T0 + 20 * MIN })).toMatchObject({ line: "The agent is finishing.", poll: true });
    expect(run({ q: q({ status: "answered", answer: "Here." }), seen: stopped, at: T0 + 20 * MIN })).toMatchObject({ line: "The agent answered.", poll: false, seen: { over: true } });
  });
  it("a question that is not open is never stopped", () => {
    expect(run({ q: q({ status: "posting" }), seen: null, at: T0 + 99 * MIN })).toMatchObject({ line: SENDING, deadline: null });
  });
  it("my question that I sent: the five minutes run from the read that settled it", () => {
    const v = run({ q: q(), sent, at: T0 + 3 * MIN });
    expect(v).toMatchObject({ settled: true, deadline: T0 + 8 * MIN });
  });
});

describe("reading", () => {
  it("every 3 s while sent waits for a read, or the question is posting or open; never for an ended one or none", () => {
    expect(run({ sent, fresh: false }).poll).toBe(true);
    expect(run({ q: q({ status: "posting", by: "bob" }) }).poll).toBe(true);
    expect(run({ q: q({ by: "bob" }) }).poll).toBe(true);
    for (const status of ["answered", "failed", "not_posted"] as const) expect(run({ q: q({ status }) }).poll).toBe(false);
    expect(run({ q: null }).poll).toBe(false);
  });
});

describe("the name of a question", () => {
  const made = () => "new-id-0001";
  it("is made when nothing was sent, the same text reuses it, another text or a settled one is new", () => {
    expect(nextSent(null, "why?", made)).toEqual({ id: "new-id-0001", text: "why?" });
    expect(nextSent({ id: "old-id-0001", text: "why?" }, "why?", made)).toEqual({ id: "old-id-0001", text: "why?" });
    expect(nextSent({ id: "old-id-0001", text: "why?" }, "why? more", made).id).toBe("new-id-0001");
    // the same words asked again after an answer: sent was dropped when it settled, so the name is new
    expect(nextSent(null, "why?", made).id).toBe("new-id-0001");
  });
});
