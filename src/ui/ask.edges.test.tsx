import { act, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MAYBE } from "../lib/asking";
import { queryClient } from "../api/queryClient";
import { apiError, json, meOf } from "../test/harness";
import { fakeClock, field, INC_TS, open, posts, READING, reads, setQuestion, setup, steps, TS, user, world } from "../test/ask";

// What random sequences against a model of the agent found. React draws between the timers here (`steps`), as in a browser.
fakeClock();
type Body = { text: string; id: string };
const WAIT = "The agent is still answering a question here. Wait for that one.";
const ANSWERED = { id: "old-12345", by: "bob", status: "answered" as const, answer: "Done.", ended_at: "2026-12-22T08:00:00Z" };
const ask = async (text = "q") => { await user().type(field(), `${text}{Enter}`); await steps(1000); };
const mineOpen = (status: "open" | "posting" | "not_posted" = "open") => (_r: Request, b: unknown) => { setQuestion({ id: (b as Body).id, text: (b as Body).text, status }); return json(202, {}); };
const bobOpen = { id: "bob-12345", by: "bob", status: "open" as const };

describe("1. a 409 is never refused without a word", () => {
  it("the last question was over when the page read, and somebody else's opened since: the sentence stands, and the question is followed", async () => {
    let slow = false;
    setup("developer", () => { slow = true; setQuestion(bobOpen); return apiError(409, "busy", "x"); });
    setQuestion(ANSWERED);
    await open();
    // The read after the 409 takes 400 ms, so that React draws the 409 with the old read still in place.
    const f = globalThis.fetch;
    vi.stubGlobal("fetch", async (r: Request) => { if (slow && r.method === "GET" && r.url.includes("/memory/threads/")) await new Promise((res) => setTimeout(res, 400)); return f(r); });
    await ask("mine");
    expect(screen.getByRole("alert")).toHaveTextContent(WAIT);
    expect(screen.getByText(READING)).toBeInTheDocument();
    expect(field()).toHaveValue("mine");
  });
  it("the read after the 409 fails: the sentence stays and the reading goes on until one lands", async () => {
    let fail = false;
    const seen = setup("developer", () => { fail = true; setQuestion(bobOpen); return apiError(409, "busy", "x"); }, { [`GET /memory/threads/${TS}`]: () => (fail ? apiError(503, "unavailable", "x") : json(200, world.thread)) });
    setQuestion(ANSWERED);
    await open();
    await ask("mine");
    await steps(7000);
    expect(screen.getByRole("alert")).toHaveTextContent(WAIT);
    const at = reads(seen);
    await steps(6000);
    expect(reads(seen)).toBeGreaterThan(at);
    fail = false;
    setQuestion({ ...bobOpen, status: "answered", answer: "Done.", ended_at: "2026-12-22T09:01:00Z" });
    await steps(4000);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("The agent answered.")).toBeInTheDocument();
  });
  it("that question is then forgotten: the sentence goes with it", async () => {
    setup("developer", () => { setQuestion(bobOpen); return apiError(409, "busy", "x"); });
    await open();
    await ask("mine");
    expect(screen.getByRole("alert")).toHaveTextContent(WAIT);
    setQuestion(null);
    await steps(4000);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("2. the first read fails once", () => {
  it("the field comes with the client's own retry", async () => {
    let n = 0;
    setup("developer", undefined, { [`GET /memory/threads/${INC_TS}`]: () => (++n === 1 ? apiError(503, "unavailable", "x") : json(200, world.thread)) });
    await open("/incidents/112");
    expect(screen.getByText("The conversation could not be read.")).toBeInTheDocument();
    await steps(61_000, 1000);
    expect(screen.getByRole("textbox", { name: "Ask about this incident" })).toBeInTheDocument();
  });
});

describe("3. after Nothing was sent", () => {
  it("the field can be emptied, and the line goes with the text it belonged to", async () => {
    setup("developer", mineOpen("not_posted"));
    await open();
    await ask("q");
    expect(screen.getByRole("alert")).toHaveTextContent("Nothing was sent.");
    await user().clear(field());
    await steps(4000);
    expect(field()).toHaveValue("");
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("4. a refused repeat keeps the name", () => {
  it("the repeat after a lost answer is refused, and the next press still carries the first name", async () => {
    let n = 0;
    const seen = setup("developer", (r, b) => { n++; if (n === 1) return apiError(503, "unavailable", "x"); if (n === 2) return apiError(429, "throttled", "x"); return mineOpen()(r, b); });
    await open();
    await ask("q");
    await user().type(field(), "{Enter}");
    await steps(1000);
    expect(screen.getByRole("alert")).toHaveTextContent("Ten questions");
    await user().type(field(), "{Enter}");
    await steps(1000);
    const ids = posts(seen).map((p) => (p.body as Body).id);
    expect(ids).toHaveLength(3);
    expect(new Set(ids).size).toBe(1);
  });
});

describe("6. the POST was lost and no read has come", () => {
  it("says the one sentence, keeps reading, and the text stays", async () => {
    let down = false;
    const seen = setup("developer", undefined, { [`GET /memory/threads/${TS}`]: () => (down ? apiError(503, "unavailable", "x") : json(200, world.thread)) });
    await open();
    const f = globalThis.fetch;
    vi.stubGlobal("fetch", (r: Request) => { if (r.method === "POST") { down = true; return Promise.reject(new TypeError("offline")); } return f(r); });
    await ask("q");
    expect(screen.getByRole("alert")).toHaveTextContent(MAYBE);
    expect(screen.queryByText("Sending…")).toBeNull();
    const at = reads(seen);
    await steps(7000);
    expect(reads(seen)).toBeGreaterThan(at);
    expect(field()).toHaveValue("q");
    down = false;
    await steps(4000);
    expect(screen.getByRole("alert")).toHaveTextContent(MAYBE);
  });
  it("a POST nobody answers ends after 20 seconds, and is treated as lost", async () => {
    setup();
    await open();
    const f = globalThis.fetch;
    vi.stubGlobal("fetch", (r: Request) => (r.method === "POST" ? new Promise((_res, rej) => r.signal.addEventListener("abort", () => rej(new DOMException("aborted", "AbortError")))) : f(r)));
    await user().type(field(), "q{Enter}");
    await steps(19_000, 1000);
    expect(screen.getByText("Sending…")).toBeInTheDocument();
    await steps(3000, 500);
    expect(screen.getByRole("alert")).toHaveTextContent(MAYBE);
    expect(field()).toHaveValue("q");
  });
});

describe("7. the storage belongs to the person", () => {
  it("a draft of somebody else in the same tab is not seen, and what is typed is kept under the name", async () => {
    sessionStorage.setItem(`nj-ask:${TS}`, "somebody else's words");
    sessionStorage.setItem(`nj-ask:bob:${TS}`, "bob's words");
    setup();
    await open();
    expect(field()).toHaveValue("");
    await user().type(field(), "mine");
    expect(sessionStorage.getItem(`nj-ask:alice:${TS}`)).toBe("mine");
  });
});

describe("8. the focus", () => {
  it("returns to the field after the POST, but not away from something the person went to", async () => {
    let release: () => void = () => {};
    const hold = new Promise<void>((r) => (release = r));
    setup("developer", mineOpen());
    await open();
    const f = globalThis.fetch;
    vi.stubGlobal("fetch", async (r: Request) => { if (r.method === "POST") await hold; return f(r); });
    await user().type(field(), "q{Enter}");
    const skip = document.querySelector<HTMLElement>("a.nj-skip")!;
    act(() => skip.focus());
    release();
    await steps(1000);
    expect(skip).toHaveFocus();
  });
});

describe("what the second round found", () => {
  it("1. emptying the field under a line that told nothing keeps the question: Slack then refuses, and the words come back", async () => {
    setup("developer", mineOpen("posting"));
    await open();
    await ask("q");
    expect(screen.getByText("Sending…")).toBeInTheDocument();
    await steps(10_000, 1000);
    await user().clear(field());
    setQuestion({ id: world.thread.question!.id, text: "q", status: "not_posted", ended_at: "2026-12-22T09:00:30Z" });
    await steps(4000);
    expect(screen.getByRole("alert")).toHaveTextContent("Nothing was sent.");
    expect(field()).toHaveValue("q");
  });
  it("3. a session that becomes somebody else's drops the first person's words", async () => {
    setup();
    await open();
    await user().type(field(), "alice's words");
    act(() => queryClient.setQueryData(["me"], meOf({ username: "bob", role: "developer" })));
    await steps(500);
    expect(field()).toHaveValue("");
    expect(sessionStorage.getItem(`nj-ask:alice:${TS}`)).toBe("alice's words");
  });
});
