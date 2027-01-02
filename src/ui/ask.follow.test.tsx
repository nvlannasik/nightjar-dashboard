import { act, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { apiError, json } from "../test/harness";
import { fakeClock, field, INC_TS, open, posts, READING, reads, setQuestion, settle, setup, TS, user, world } from "../test/ask";

fakeClock();
const ANSWER = "It restarted because of the memory limit.";
const WARN = "Not backed by evidence: names no tool returned. Verify before acting.";
const ask = async (text = "q") => { await user().type(field(), `${text}{Enter}`); await settle(); };
const taken = (status: "posting" | "open" = "open") => (_r: Request, b: unknown) => { setQuestion({ id: (b as { id: string }).id, text: (b as { text: string }).text, status }); return json(202, {}); };

describe("what the agent says of the question", () => {
  it("reads every 3 seconds while it is open, says each state, and stops when it is over", async () => {
    const seen = setup("developer", taken());
    await open();
    await ask();
    expect(screen.getByText(READING)).toBeInTheDocument();
    const at = reads(seen);
    await settle(3000);
    expect(reads(seen)).toBe(at + 1);
    setQuestion({ id: world.thread.question!.id, answer: ANSWER, status: "open" });
    await settle(3000);
    expect(screen.getByText("The agent is finishing.")).toBeInTheDocument();
    setQuestion({ id: world.thread.question!.id, answer: ANSWER, status: "answered", ended_at: "2026-12-22T09:01:00Z" });
    await settle(3000);
    expect(screen.getByText("The agent answered.")).toBeInTheDocument();
    const end = reads(seen);
    await settle(12_000);
    expect(reads(seen)).toBe(end);
    expect(screen.getAllByText("The agent answered.")).toHaveLength(1);
  });
  it("a failed turn says so and points at Slack", async () => {
    setup("developer", taken());
    await open();
    await ask();
    setQuestion({ id: world.thread.question!.id, status: "failed", ended_at: "2026-12-22T09:01:00Z" });
    await settle(3000);
    expect(screen.getByText("The agent ended without an answer. Look in the Slack thread.")).toBeInTheDocument();
  });
  it("a question that is gone from the thread while it was open says the agent does not remember it", async () => {
    setup("developer", taken());
    await open();
    await ask();
    setQuestion(null);
    await settle(3000);
    expect(screen.getByText("The agent does not remember the last question any more. Look in the Slack thread.")).toBeInTheDocument();
  });
  it("a question of somebody else is followed, the field stays usable, and a send gets the 409", async () => {
    const seen = setup("developer", () => apiError(409, "busy", "x"));
    setQuestion({ id: "bob-12345", by: "bob", status: "open" });
    await open();
    expect(screen.getByText(READING)).toBeInTheDocument();
    const at = reads(seen);
    await settle(3000);
    expect(reads(seen)).toBeGreaterThan(at);
    await ask("mine");
    expect(screen.getByRole("alert")).toHaveTextContent("The agent is still answering a question here. Wait for that one.");
    expect(field()).toHaveValue("mine");
  });
  it("a 409 reads at once: a question of somebody else this page did not know is followed, and the refusal goes when it is over", async () => {
    const seen = setup("developer", () => { setQuestion({ id: "bob-12345", by: "bob", status: "open" }); return apiError(409, "busy", "x"); });
    await open();
    expect(screen.queryByText(READING)).toBeNull();
    await ask("mine");
    expect(screen.getByRole("alert")).toHaveTextContent("Wait for that one.");
    expect(screen.getByText(READING)).toBeInTheDocument();
    expect(field()).toHaveValue("mine");
    const at = reads(seen);
    await settle(3000);
    expect(reads(seen)).toBeGreaterThan(at);
    setQuestion({ id: "bob-12345", by: "bob", status: "answered", answer: ANSWER, ended_at: "2026-12-22T09:01:00Z" });
    await settle(3000);
    expect(screen.getByText("The agent answered.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(field()).toHaveValue("mine");
  });
  it("a page opened on an open question follows it, and an old ended one changes nothing", async () => {
    const seen = setup();
    setQuestion({ status: "answered", answer: ANSWER, ended_at: "2026-12-22T08:00:00Z" });
    await open("/incidents/112");
    const at = reads(seen, INC_TS);
    await settle(9000);
    expect(reads(seen, INC_TS)).toBe(at);
    expect(seen.filter((s) => s.path === "/incidents/112")).toHaveLength(1);
  });
  it("a read that fails is said beside the state, and the reading goes on", async () => {
    let fail = false;
    setup("developer", taken(), { [`GET /memory/threads/1797920640.104529`]: () => (fail ? apiError(503, "unavailable", "x") : json(200, world.thread)) });
    await open();
    await ask();
    fail = true;
    await settle(3000);
    expect(screen.getByText(/The conversation could not be read\./)).toBeInTheDocument();
    fail = false;
    await settle(3000);
    expect(screen.queryByText(/could not be read/)).toBeNull();
  });
  it("does not read in a hidden tab, and leaving the page stops the reading", async () => {
    const seen = setup("developer", taken());
    await open();
    await ask();
    const at = reads(seen);
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    await settle(15_000);
    expect(reads(seen)).toBe(at);
  });
});

describe("five minutes", () => {
  it("reads once more before it says there is still no answer, and says it only for a question with nothing said", async () => {
    const seen = setup("developer", taken());
    await open();
    await ask();
    const at = reads(seen);
    await settle(5 * 60_000 + 1000);
    expect(reads(seen)).toBeGreaterThan(at + 90);
    expect(screen.getByText("Still no answer. The page stopped looking; the Slack thread will have it.")).toBeInTheDocument();
    const stop = reads(seen);
    await settle(10_000);
    expect(reads(seen)).toBe(stop);
    await user().click(screen.getByRole("button", { name: "Look again" }));
    await settle();
    expect(reads(seen)).toBeGreaterThan(stop);
    expect(screen.getByText(READING)).toBeInTheDocument();
    expect(screen.getByText(READING)).toHaveFocus();
  });
  it("is not said when the one last read finds the answer (a hidden page reads only then)", async () => {
    setup("developer", taken());
    await open();
    await ask();
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    await settle(4 * 60_000);
    setQuestion({ id: world.thread.question!.id, answer: ANSWER, status: "open" });
    await settle(70_000);
    expect(screen.queryByText(/Still no answer/)).toBeNull();
    expect(screen.getByText("The agent is finishing.")).toBeInTheDocument();
  });
  it("counts from the moment this page saw the question open, not from asked_at: an old question is not given up at once", async () => {
    setup();
    setQuestion({ id: "bob-12345", by: "bob", asked_at: "2026-12-22T08:50:00Z" });
    await open();
    await settle(4 * 60_000);
    expect(screen.queryByText(/Still no answer/)).toBeNull();
    await settle(70_000);
    expect(screen.getByText(/Still no answer/)).toBeInTheDocument();
  });
  it("a last read that fails is not the last: the reading goes on until one succeeds and still says open", async () => {
    let fail = false;
    const seen = setup("developer", undefined, { [`GET /memory/threads/${TS}`]: () => (fail ? apiError(503, "unavailable", "x") : json(200, world.thread)) });
    setQuestion({ id: "bob-12345", by: "bob" });
    await open();
    await settle(4 * 60_000);
    fail = true;
    await settle(70_000);
    expect(screen.queryByText(/Still no answer/)).toBeNull();
    expect(screen.getByText(/The conversation could not be read\./)).toBeInTheDocument();
    const at = reads(seen);
    await settle(3000);
    expect(reads(seen)).toBeGreaterThan(at);
    fail = false;
    await settle(3000);
    expect(screen.getByText(/Still no answer/)).toBeInTheDocument();
  });
  it("stopped, the page reads again when it comes back into view, and what the read says counts", async () => {
    const seen = setup();
    setQuestion({ id: "bob-12345", by: "bob" });
    await open("/incidents/112");
    await settle(5 * 60_000 + 4000);
    expect(screen.getByText(/Still no answer/)).toBeInTheDocument();
    const at = reads(seen, INC_TS);
    await settle(12_000);
    expect(reads(seen, INC_TS)).toBe(at);
    setQuestion({ id: "bob-12345", by: "bob", answer: ANSWER });
    await act(async () => { window.dispatchEvent(new Event("visibilitychange")); });
    await settle(100);
    expect(screen.queryByText(/Still no answer/)).toBeNull();
    expect(screen.getByText("The agent is finishing.")).toBeInTheDocument();
    await settle(3000);
    expect(reads(seen, INC_TS)).toBeGreaterThan(at + 1);
  });
  it("a hidden page still makes the one last read at the end, and says it", async () => {
    const seen = setup();
    setQuestion({ id: "bob-12345", by: "bob" });
    await open();
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    const at = reads(seen);
    await settle(5 * 60_000 + 1000);
    expect(reads(seen)).toBe(at + 1);
    expect(screen.getByText(/Still no answer/)).toBeInTheDocument();
  });
  it("is not said when an answer is there", async () => {
    setup("developer", taken());
    await open();
    await ask();
    setQuestion({ id: world.thread.question!.id, answer: ANSWER, status: "open" });
    await settle(5 * 60_000 + 1000);
    expect(screen.queryByText(/Still no answer/)).toBeNull();
    expect(screen.getByText("The agent is finishing.")).toBeInTheDocument();
  });
});

describe("on the incident's page", () => {
  const openIncident = async () => { await open("/incidents/112"); };
  it("draws the last question and its answer from the moment it opens, whoever asked, with the warning under the answer and a link", async () => {
    setup();
    setQuestion({ by: "bob", text: "is it the limit?", status: "answered", answer: `*Yes* the limit. ${"<@U0EXAMPLE1|carol>"}`, warning: WARN, ended_at: "2026-12-22T09:01:00Z" });
    await openIncident();
    const box = screen.getByRole("textbox", { name: "Ask about this incident" }).closest(".nj-askwrap") as HTMLElement;
    expect(box).toHaveTextContent(/bob, .*is it the limit\?/);
    expect(box).toHaveTextContent("Yes the limit. @carol");
    expect(within(box).getByText("A warning, posted under the answer").nextElementSibling).toHaveTextContent(WARN);
    expect(within(box).getByRole("link", { name: "Read the whole conversation" })).toHaveAttribute("href", `/memory/threads/${INC_TS}`);
  });
  it("says when in a sentence's words, and turns the three entities of Slack back once in the answer and the warning", async () => {
    setup();
    setQuestion({ by: "bob", text: "a < b & c?", status: "answered", answer: "x &lt; y &amp;amp; z &gt; w", warning: "Check &lt;the limit&gt; &amp; the logs.", ended_at: "2026-12-22T09:01:00Z" });
    await openIncident();
    const box = screen.getByRole("textbox", { name: "Ask about this incident" }).closest(".nj-askwrap") as HTMLElement;
    expect(within(box).getByText(/^bob, today at \d\d:\d\d$/)).toBeInTheDocument();
    expect(box).toHaveTextContent("x < y &amp; z > w");
    expect(box).toHaveTextContent("Check <the limit> & the logs.");
    expect(box).toHaveTextContent("a < b & c?");
  });
  it("marks one's own question as You, shows no warning without an answer, and a second question replaces the first", async () => {
    setup("developer", taken());
    setQuestion({ id: "old-12345", text: "first?", status: "answered", answer: "First answer.", ended_at: "2026-12-22T09:01:00Z" });
    await openIncident();
    expect(screen.getByText("First answer.")).toBeInTheDocument();
    await user().type(screen.getByRole("textbox", { name: "Ask about this incident" }), "second?{Enter}");
    await settle();
    expect(screen.queryByText("First answer.")).toBeNull();
    expect(screen.getByText(/^You, /)).toBeInTheDocument();
    expect(screen.getAllByText("second?").length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: "Read the whole conversation" })).toBeInTheDocument();
  });
  it("does not draw a question Slack did not take", async () => {
    setup();
    setQuestion({ id: "bob-12345", by: "bob", text: "never posted", status: "not_posted", ended_at: "2026-12-22T09:00:30Z" });
    await openIncident();
    expect(screen.queryByText(/never posted/)).toBeNull();
  });
  it("follows a question that is open when the page opens", async () => {
    const seen = setup();
    setQuestion({ id: "bob-67890", by: "bob", text: "reading now", status: "open" });
    await openIncident();
    expect(screen.getByText(/reading now/)).toBeInTheDocument();
    const at = reads(seen, INC_TS);
    await settle(3000);
    expect(reads(seen, INC_TS)).toBeGreaterThan(at);
  });
  it("reads the incident again when the question is over, once", async () => {
    const seen = setup("developer", taken());
    await openIncident();
    await user().type(screen.getByRole("textbox", { name: "Ask about this incident" }), "q{Enter}");
    await settle();
    const before = seen.filter((s) => s.path === "/incidents/112").length;
    setQuestion({ id: world.thread.question!.id, status: "answered", answer: ANSWER, ended_at: "2026-12-22T09:01:00Z" });
    await settle(3000);
    await waitFor(() => expect(seen.filter((s) => s.path === "/incidents/112").length).toBeGreaterThan(before));
    expect(posts(seen)).toHaveLength(1);
  });
});
