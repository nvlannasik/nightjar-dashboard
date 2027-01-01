import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { incident, NOW, openCount } from "../test/fixtures";
import { thread, threads } from "../test/memory";
import { apiError, json, meOf, mockApi, renderApp } from "../test/harness";

const TS = "1797920640.104529";
type T = typeof thread;
const agent = (text: string): T["messages"][number] => ({ role: "agent", texts: [text], calls: [], results: [], other: [] });
const person = (text: string): T["messages"][number] => ({ role: "user", texts: [text], calls: [], results: [], other: [] });

// What the agent holds, changed by the test as the turn goes on.
let now: T;
const setup = (role: "admin" | "developer" | "read_only" = "developer", post: (body: unknown) => Response = () => json(202, { status: "queued" }), extra: Record<string, () => Response> = {}) => {
  now = { ...thread, answering: false };
  return mockApi({
    "GET /auth/me": () => json(200, meOf({ role })),
    "GET /incidents/open-count": () => json(200, openCount),
    "GET /memory/threads": () => json(200, threads),
    [`GET /memory/threads/${TS}`]: () => json(200, now),
    "GET /incidents/431": () => json(200, incident),
    "GET /incidents/112": () => json(200, incident),
    [`POST /threads/${TS}/messages`]: (_r, body) => post(body),
    ...extra,
  });
};
const reads = (seen: ReturnType<typeof setup>) => seen.filter((s) => s.method === "GET" && s.path === `/memory/threads/${TS}`).length;
const posts = (seen: ReturnType<typeof setup>) => seen.filter((s) => s.method === "POST");
const settle = (ms = 100) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const user = () => userEvent.setup({ delay: null });
const field = () => screen.getByRole("textbox", { name: "Write to the agent" });
const status = () => screen.getAllByRole("status").map((s) => s.textContent).join("|");
const open = async () => {
  renderApp(`/memory/threads/${TS}`);
  await settle(); await settle();
  return field();
};
const READING = "The agent is reading. The answer comes here and in the Slack thread.";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout", "setInterval", "clearInterval"], shouldAdvanceTime: true });
  vi.setSystemTime(new Date(NOW));
  sessionStorage.clear();
});
afterEach(() => vi.useRealTimers());

describe("the field that writes to the agent", () => {
  it("is for a developer and an admin: a reader sees none, and nothing is asked for them", async () => {
    const seen = setup("read_only");
    renderApp("/incidents/112");
    await settle(); await settle();
    expect(screen.queryByRole("textbox", { name: /ask/i })).toBeNull();
    expect(seen.some((s) => s.path.startsWith("/memory/threads/"))).toBe(false);
  });

  it("sends on Enter, empties, keeps the focus and says the agent is reading", async () => {
    const seen = setup();
    const u = user();
    await open();
    await u.type(field(), "  why did it restart?{Enter}");
    await settle();
    expect(posts(seen)).toHaveLength(1);
    expect(posts(seen)[0]!.body).toEqual({ text: "why did it restart?" });
    expect(field()).toHaveValue("");
    expect(field()).toHaveFocus();
    expect(screen.getByText(READING)).toBeInTheDocument();
  });

  it("sends nothing twice: a second press while the first is out, and an empty text, send nothing", async () => {
    let release: () => void = () => {};
    const hold = new Promise<void>((r) => { release = r; });
    const seen = setup("developer", () => json(202, { status: "queued" }));
    vi.stubGlobal("fetch", ((f) => async (r: Request) => { if (r.method === "POST") await hold; return f(r); })(globalThis.fetch));
    const u = user();
    await open();
    await u.type(field(), "   {Enter}");
    expect(posts(seen)).toHaveLength(0);
    await u.type(field(), "hello{Enter}{Enter}");
    await u.click(screen.getByRole("button", { name: "Send" }));
    await settle();
    // two submits in one tick, before React has drawn the busy button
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
  ])("a %i %s keeps the text and says why", async (status, code, words) => {
    setup("developer", () => apiError(status, code, "x"));
    const u = user();
    await open();
    await u.type(field(), "question?{Enter}");
    await settle();
    expect(screen.getByRole("alert")).toHaveTextContent(words);
    expect(field()).toHaveValue("question?");
    expect(screen.queryByText(READING)).toBeNull();
  });

  it("a 429 says when to try again; a 422 says what is wrong", async () => {
    let n = 0;
    setup("developer", () => (++n === 1 ? apiError(429, "throttled", "x", { "Retry-After": "240" }) : apiError(422, "invalid_text", "x")));
    const u = user();
    await open();
    await u.type(field(), "a{Enter}");
    await settle();
    expect(screen.getByRole("alert")).toHaveTextContent("Ten questions in ten minutes is the most. Try again in 4m.");
    await u.type(field(), "{Enter}");
    await settle();
    expect(screen.getByRole("alert")).toHaveTextContent(/cannot be sent/);
    expect(field()).toHaveValue("a");
  });

  it("an answer that was lost may still have been posted: when the thread says it is answering, it counts as sent", async () => {
    const seen = setup("developer", () => { now = { ...now, answering: true }; return apiError(503, "unavailable", "x"); });
    const u = user();
    await open();
    await u.type(field(), "still there?{Enter}");
    await settle();
    expect(screen.getByText(READING)).toBeInTheDocument();
    expect(field()).toHaveValue("");
    expect(posts(seen)).toHaveLength(1);
  });

  it("an answer that was lost and a thread that is not answering keeps the text and says to look in Slack", async () => {
    setup("developer", () => apiError(503, "unavailable", "x"));
    const u = user();
    await open();
    await u.type(field(), "still there?{Enter}");
    await settle();
    expect(screen.getByRole("alert")).toHaveTextContent(/may not have been sent.*Slack thread/s);
    expect(field()).toHaveValue("still there?");
  });

  it("no network at all is the same: the text stays", async () => {
    setup("developer");
    const f = globalThis.fetch;
    vi.stubGlobal("fetch", (r: Request) => (r.method === "POST" ? Promise.reject(new TypeError("offline")) : f(r)));
    const u = user();
    await open();
    await u.type(field(), "q{Enter}");
    await settle();
    expect(screen.getByRole("alert")).toHaveTextContent(/may not have been sent/);
    expect(field()).toHaveValue("q");
  });
});

describe("after it was sent", () => {
  it("reads every 3 seconds, shows the answer without a reload, and announces it once", async () => {
    const seen = setup();
    const u = user();
    await open();
    await u.type(field(), "q{Enter}");
    await settle();
    const before = reads(seen);
    now = { ...now, answering: true };
    await settle(3000);
    expect(reads(seen)).toBe(before + 1);
    now = { ...now, answering: false, messages: [...now.messages, person("q"), agent("It restarted because of the memory limit.")] };
    await settle(3000);
    expect(screen.getAllByText(/It restarted because of the memory limit\./).length).toBeGreaterThan(0);
    expect(status()).toContain("The agent answered.");
    const at = reads(seen);
    await settle(9000);
    expect(reads(seen)).toBe(at);
    expect(screen.getAllByText("The agent answered.")).toHaveLength(1);
  });

  it("an end with nothing from the agent says so", async () => {
    setup();
    const u = user();
    await open();
    await u.type(field(), "q{Enter}");
    await settle();
    now = { ...now, answering: true };
    await settle(3000);
    now = { ...now, answering: false };
    await settle(3000);
    expect(screen.getByText("The agent ended without an answer. The Slack thread says why.")).toBeInTheDocument();
  });

  it("after five minutes it stops and says so, and a button looks again", async () => {
    const seen = setup();
    const u = user();
    await open();
    await u.type(field(), "q{Enter}");
    await settle();
    now = { ...now, answering: true };
    await settle(5 * 60_000 + 1000);
    expect(screen.getByText("Still no answer. The page stopped looking; the Slack thread will have it.")).toBeInTheDocument();
    const at = reads(seen);
    await settle(10_000);
    expect(reads(seen)).toBe(at);
    await u.click(screen.getByRole("button", { name: "Look again" }));
    await settle();
    expect(reads(seen)).toBeGreaterThan(at);
    expect(screen.getByText(READING)).toBeInTheDocument();
  });

  it("does not read in a hidden tab", async () => {
    const seen = setup();
    const u = user();
    await open();
    await u.type(field(), "q{Enter}");
    await settle();
    now = { ...now, answering: true };
    await settle(3000);
    const at = reads(seen);
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    await settle(15_000);
    expect(reads(seen)).toBe(at);
  });

  it("a page opened on a thread that is answering reads at once and follows it", async () => {
    const seen = setup();
    now = { ...thread, answering: true };
    await open();
    expect(screen.getByText(READING)).toBeInTheDocument();
    const at = reads(seen);
    now = { ...now, answering: false, messages: [...now.messages, agent("Done.")] };
    await settle(3000);
    expect(reads(seen)).toBeGreaterThan(at);
    expect(screen.getAllByText("The agent answered.")).toHaveLength(1);
  });

  it("leaving the page stops the reading", async () => {
    const seen = setup();
    const u = user();
    const router = renderApp(`/memory/threads/${TS}`);
    await settle(); await settle();
    await u.type(field(), "q{Enter}");
    await settle();
    now = { ...now, answering: true };
    await act(async () => { await router.navigate("/memory/threads"); });
    await settle();
    const at = reads(seen);
    await settle(20_000);
    expect(reads(seen)).toBe(at);
  });
});

describe("the draft", () => {
  it("survives a reload within the tab, per thread, and goes when it was sent", async () => {
    setup();
    const u = user();
    await open();
    await u.type(field(), "half a thought");
    expect(sessionStorage.getItem(`nj-ask:${TS}`)).toBe("half a thought");
    cleanup();
    await open();
    expect(field()).toHaveValue("half a thought");
    await u.type(field(), "{Enter}");
    await settle();
    expect(sessionStorage.getItem(`nj-ask:${TS}`)).toBeNull();
  });
});

describe("the length", () => {
  it("shows the count only near the end, and over it the button says why it does not send", async () => {
    const seen = setup();
    const u = user();
    await open();
    await u.click(field());
    await u.paste("a".repeat(100));
    expect(screen.queryByText(/of 4,000/)).toBeNull();
    await u.paste("a".repeat(3600));
    expect(screen.getByText("3,700 of 4,000")).toBeInTheDocument();
    await u.paste("a".repeat(400));
    const b = screen.getByRole("button", { name: "100 over the limit" });
    expect(b).toBeDisabled();
    await u.type(field(), "{Enter}");
    expect(posts(seen)).toHaveLength(0);
  });
});

describe("on the incident's page", () => {
  it("says where the question goes, shows the question and the answer under the field with a link to the whole conversation, and reads the incident again", async () => {
    now = { ...thread, thread_ts: "1797900000.000100" };
    const seen = mockApi({
      "GET /auth/me": () => json(200, meOf({ role: "developer" })),
      "GET /incidents/open-count": () => json(200, openCount),
      "GET /incidents": () => json(200, { items: [], total: 0, has_more: false, clusters: [] }),
      "GET /incidents/112": () => json(200, incident),
      "GET /incidents/112/harness": () => json(200, { items: [] }),
      "GET /memory/threads/1797900000.000100": () => json(200, now),
      "POST /threads/1797900000.000100/messages": () => json(202, { status: "queued" }),
    });
    const u = user();
    renderApp("/incidents/112");
    await settle(); await settle();
    const box = screen.getByRole("textbox", { name: "Ask about this incident" });
    expect(screen.getByText("Asked in the Slack thread, under your name.")).toBeInTheDocument();
    await u.type(box, "is it the limit?{Enter}");
    await settle();
    now = { ...now, answering: true };
    await settle(3000);
    now = { ...now, answering: false, messages: [...now.messages, person("is it the limit?"), agent("Yes, the limit.")] };
    await settle(3000);
    await waitFor(() => expect(screen.getAllByText(/Yes, the limit\./).length).toBeGreaterThan(0));
    // the answer may have led to an approval card or changed the incident: it is read again
    expect(seen.filter((s) => s.path === "/incidents/112").length).toBeGreaterThan(1);
    expect(screen.getByRole("link", { name: "Read the whole conversation" })).toHaveAttribute("href", "/memory/threads/1797900000.000100");
  });
});
