import { cleanup, fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { thread, threadGone } from "../test/memory";
import { apiError, json } from "../test/harness";
import { MAYBE } from "../lib/asking";
import { clearDrafts } from "../lib/draft";
import { fakeClock, field, INC_TS, open, posts, READING, setQuestion, settle, setup, TS, user, type Q } from "../test/ask";

fakeClock();
type Body = { text: string; id: string };
/** The agent takes the question as it is sent and reports it with this status. */
const takes = (status: Q["status"] = "open") => (_r: Request, body: unknown) => {
  const b = body as Body;
  setQuestion({ id: b.id, text: b.text, status });
  return json(202, { status: "queued" });
};

describe("the field that writes to the agent", () => {
  it("is for a developer and an admin: a reader sees none, and nothing is asked for them", async () => {
    const seen = setup("read_only");
    await open("/incidents/112");
    expect(screen.queryByRole("textbox", { name: /ask/i })).toBeNull();
    expect(seen.some((s) => s.path.startsWith("/memory/threads/"))).toBe(false);
  });
  it("is not drawn by an agent that does not say how a question is doing", async () => {
    const { question: _q, ...older } = thread;
    void _q;
    setup("developer", undefined, { [`GET /memory/threads/${TS}`]: () => json(200, older) });
    await open();
    expect(screen.queryByRole("textbox")).toBeNull();
  });
  it("is there for a conversation that is no longer held, as it is on its incident's page", async () => {
    setup("developer", undefined, { [`GET /memory/threads/${threadGone.thread_ts}`]: () => json(200, threadGone) });
    await open(`/memory/threads/${threadGone.thread_ts}`);
    expect(screen.getByRole("textbox", { name: "Write to the agent" })).toBeInTheDocument();
  });

  it("sends on Enter with a name for the question, and while it is being posted says so and keeps the text", async () => {
    const seen = setup("developer", takes("posting"));
    await open();
    await user().type(field(), "  why did it restart?{Enter}");
    await settle();
    expect(posts(seen)).toHaveLength(1);
    expect(posts(seen)[0]!.body).toMatchObject({ text: "why did it restart?" });
    expect((posts(seen)[0]!.body as Body).id).toMatch(/^[A-Za-z0-9-]{8,64}$/);
    expect(screen.getByText("Sending…")).toBeInTheDocument();
    expect(field()).toHaveValue("  why did it restart?");
  });
  it("the text and its draft go when a read shows the question open, and the focus is in the field", async () => {
    setup("developer", takes("open"));
    await open();
    await user().type(field(), "why did it restart?");
    await user().click(screen.getByRole("button", { name: "Send" }));
    await settle();
    expect(field()).toHaveValue("");
    expect(sessionStorage.getItem(`nj-ask:alice:${TS}`)).toBeNull();
    expect(screen.getByText(READING)).toBeInTheDocument();
    expect(field()).toHaveFocus();
  });
  it("sends nothing twice: two submits in one tick send one, an empty text sends nothing", async () => {
    let release: () => void = () => {};
    const hold = new Promise<void>((r) => (release = r));
    const seen = setup("developer", takes());
    const f = globalThis.fetch;
    vi.stubGlobal("fetch", async (r: Request) => { if (r.method === "POST") await hold; return f(r); });
    await open();
    await user().type(field(), "   {Enter}");
    expect(posts(seen)).toHaveLength(0);
    await user().type(field(), "hello");
    fireEvent.submit(field().closest("form")!); fireEvent.submit(field().closest("form")!);
    await settle();
    release();
    await settle();
    expect(posts(seen)).toHaveLength(1);
  });

  it.each([
    [409, "busy", "The agent is still answering a question here. Wait for that one."],
    [404, "not_found", "The agent does not know this thread any more. Ask in Slack."],
    [503, "stopping", "The agent is restarting. Try again in a minute."],
    [422, "invalid_text", "That question cannot be sent. It is empty, longer than 4,000 characters, or holds a control character."],
  ])("a %i %s keeps the text and says why", async (st, code, words) => {
    setup("developer", () => apiError(st, code, "x"));
    if (st === 409) setQuestion({ id: "bob-12345", by: "bob", status: "open" }); // a 409 is somebody else's open question
    await open();
    await user().type(field(), "question?{Enter}");
    await settle();
    expect(screen.getByRole("alert")).toHaveTextContent(words);
    expect(field()).toHaveValue("question?");
    expect(field()).toHaveFocus();
  });
  it("a 429 says when to try again", async () => {
    setup("developer", () => apiError(429, "throttled", "x", { "Retry-After": "240" }));
    await open();
    await user().type(field(), "a{Enter}");
    await settle();
    expect(screen.getByRole("alert")).toHaveTextContent("Ten questions in ten minutes is the most. Try again in 4m.");
  });

  it("an answer that was lost and a read that does not hold the question: the words say so, the text stays, and the same name is sent again", async () => {
    let n = 0;
    const seen = setup("developer", (_r, b) => { n++; if (n === 1) return apiError(503, "unavailable", "x"); return takes()(_r, b); });
    await open();
    await user().type(field(), "still there?{Enter}");
    await settle();
    expect(screen.getByRole("alert")).toHaveTextContent(MAYBE);
    expect(field()).toHaveValue("still there?");
    await user().type(field(), "{Enter}");
    await settle();
    const [a, b] = posts(seen).map((p) => p.body as Body);
    expect(b!.id).toBe(a!.id);
    expect(field()).toHaveValue("");
  });
  it("the name changes when the text is edited", async () => {
    const seen = setup("developer", () => apiError(503, "unavailable", "x"));
    await open();
    await user().type(field(), "one{Enter}");
    await settle();
    await user().type(field(), " more{Enter}");
    await settle();
    const [a, b] = posts(seen).map((p) => (p.body as Body).id);
    expect(b).not.toBe(a);
  });
  it("an answer that was lost but the thread holds my question: it was taken", async () => {
    setup("developer", (r, b) => { takes()(r, b); return apiError(503, "unavailable", "x"); });
    await open();
    await user().type(field(), "still there?{Enter}");
    await settle();
    expect(screen.getByText(READING)).toBeInTheDocument();
    expect(field()).toHaveValue("");
  });
  it("no network at all is the same", async () => {
    setup("developer");
    const f = globalThis.fetch;
    vi.stubGlobal("fetch", (r: Request) => (r.method === "POST" ? Promise.reject(new TypeError("offline")) : f(r)));
    await open();
    await user().type(field(), "q{Enter}");
    await settle();
    expect(screen.getByRole("alert")).toHaveTextContent(MAYBE);
    expect(field()).toHaveValue("q");
  });
  it("another person's question in the thread is not mine: the text stays", async () => {
    setup("developer", (_r, b) => { setQuestion({ id: "other-1234", by: "bob", text: (b as Body).text }); return json(202, {}); });
    await open();
    await user().type(field(), "q{Enter}");
    await settle();
    expect(screen.getByRole("alert")).toHaveTextContent(MAYBE);
    expect(field()).toHaveValue("q");
  });
  it("Slack not taking it (not_posted) puts the text back with the words", async () => {
    setup("developer", takes("not_posted"));
    await open();
    await user().type(field(), "q{Enter}");
    await settle();
    expect(screen.getByRole("alert")).toHaveTextContent("Slack did not take the question. Nothing was sent.");
    expect(field()).toHaveValue("q");
  });
});

describe("a reload with a question sent and not settled", () => {
  const kept = (text = "why did it restart?") => {
    sessionStorage.setItem(`nj-ask-id:alice:${TS}`, JSON.stringify({ id: "q-11111111", text }));
    sessionStorage.setItem(`nj-ask:alice:${TS}`, text);
  };
  it("open, answered or failed: settled, the field and the draft go, the name goes", async () => {
    for (const status of ["open", "answered", "failed"] as const) {
      cleanup(); sessionStorage.clear(); kept();
      setup();
      setQuestion({ status, answer: status === "answered" ? "Yes." : null });
      await open();
      expect(field()).toHaveValue("");
      expect(sessionStorage.getItem(`nj-ask:alice:${TS}`)).toBeNull();
      expect(sessionStorage.getItem(`nj-ask-id:alice:${TS}`)).toBeNull();
    }
  });
  it("settled, but the field holds something else: the other words stay", async () => {
    kept();
    sessionStorage.setItem(`nj-ask:alice:${TS}`, "something I went on to write");
    setup();
    setQuestion({ status: "answered", answer: "Yes." });
    await open();
    expect(field()).toHaveValue("something I went on to write");
    expect(sessionStorage.getItem(`nj-ask-id:alice:${TS}`)).toBeNull();
  });
  it("posting: Sending, and the name stays", async () => {
    kept();
    setup();
    setQuestion({ status: "posting" });
    await open();
    expect(screen.getByText("Sending…")).toBeInTheDocument();
    expect(sessionStorage.getItem(`nj-ask-id:alice:${TS}`)).not.toBeNull();
  });
  it("not posted: the words, and an emptied field gets its text back", async () => {
    kept();
    sessionStorage.removeItem(`nj-ask:alice:${TS}`);
    setup();
    setQuestion({ status: "not_posted", ended_at: "2026-12-22T09:00:30Z" });
    await open();
    expect(screen.getByRole("alert")).toHaveTextContent("Slack did not take the question. Nothing was sent.");
    expect(field()).toHaveValue("why did it restart?");
    expect(sessionStorage.getItem(`nj-ask:alice:${TS}`)).toBe("why did it restart?");
  });
  it("nothing of it in the thread: the one sentence for a question that may not have been sent, and the name stays for a repeat", async () => {
    kept();
    setup();
    await open();
    expect(screen.getByRole("alert")).toHaveTextContent(MAYBE);
    expect(field()).toHaveValue("why did it restart?");
    expect(sessionStorage.getItem(`nj-ask-id:alice:${TS}`)).not.toBeNull();
  });
  it("the same words asked again after an answer are a new question", async () => {
    const seen = setup("developer", takes("answered"));
    await open();
    await user().type(field(), "again?{Enter}");
    await settle();
    await user().type(field(), "again?{Enter}");
    await settle();
    const [a, b] = posts(seen).map((p) => (p.body as Body).id);
    expect(b).not.toBe(a);
  });
  it("a first read that fails has no field yet, and says so in its place", async () => {
    setup("developer", undefined, { [`GET /memory/threads/${INC_TS}`]: () => apiError(503, "unavailable", "x") });
    await open("/incidents/112");
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByText("The conversation could not be read.")).toBeInTheDocument();
  });
});

describe("the draft", () => {
  it("survives a reload within the tab and goes on signing out", async () => {
    setup();
    await open();
    await user().type(field(), "half a thought");
    expect(sessionStorage.getItem(`nj-ask:alice:${TS}`)).toBe("half a thought");
    cleanup();
    await open();
    expect(field()).toHaveValue("half a thought");
    clearDrafts();
    expect(sessionStorage.length).toBe(0);
  });
});

describe("the length", () => {
  it("shows the count only near the end, and over it the button says why it does not send", async () => {
    const seen = setup();
    await open();
    await user().click(field());
    await user().paste("a".repeat(100));
    expect(screen.queryByText(/of 4,000/)).toBeNull();
    await user().paste("a".repeat(3600));
    expect(screen.getByText("3,700 of 4,000")).toBeInTheDocument();
    await user().paste("a".repeat(400));
    expect(screen.getByRole("button", { name: "100 over the limit" })).toBeDisabled();
    await user().type(field(), "{Enter}");
    expect(posts(seen)).toHaveLength(0);
  });
});
