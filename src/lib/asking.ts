import type { components } from "../api/schema";

type Q = components["schemas"]["AskedQuestion"];

/** The last question sent from this tab that no read has settled: its name and its words. */
export type Sent = { id: string; text: string };
/**
 * A question this page saw open: when it first did (the read's time, never `asked_at`: that is another clock), whether it stopped looking,
 * and `over` once a read showed it ended (then the page has nothing more to say about its going).
 */
export type Seen = { id: string; since: number; stopped: boolean; over?: true };

export const GIVE_UP_MS = 5 * 60_000;
export const SENDING = "Sending…";
export const NOT_POSTED = "Slack did not take the question. Nothing was sent.";
export const MAYBE = "The question may not have been sent. Look in the Slack thread before you ask again.";
export const GONE = "The agent does not remember the last question any more. Look in the Slack thread.";
export const STILL = "Still no answer. The page stopped looking; the Slack thread will have it.";

export type Input = {
  /** What the last read says of the thread's question (null: none). */
  q: Q | null;
  me: string;
  sent: Sent | null;
  /** What stands in the field now. */
  text: string;
  /** The POST (and the read that follows it) is running. */
  posting: boolean;
  /** The read began after the POST was over. */
  fresh: boolean;
  /** The POST got no answer, or one that does not say whether the question was taken. */
  lost: boolean;
  seen: Seen | null;
  /** When the read landed, in ms. */
  at: number;
};

export type Verdict = {
  /** The line under the field; `bad` draws it as a refusal. */
  line: string;
  bad: boolean;
  /** `sent` goes; `clear`: and the field holds its text, so it is emptied too. */
  settled: boolean;
  clear: boolean;
  /** The field is empty and gets `sent.text` back. */
  restore: boolean;
  /** Read every 3 s. */
  poll: boolean;
  /** When to read once more to know whether to stop looking (null: no such time). */
  deadline: number | null;
  /** What the page has seen once this read is counted. */
  seen: Seen | null;
};

/** What the question says of itself, whoever asked. */
export function said(q: Q | null): string {
  switch (q?.status) {
    case "posting": return SENDING;
    case "open": return q.answer ? "The agent is finishing." : "The agent is reading. The answer comes here and in the Slack thread.";
    case "answered": return "The agent answered.";
    case "failed": return "The agent ended without an answer. Look in the Slack thread.";
    default: return "";
  }
}

/** The name of the question to send: the one kept while its words are the same, a new one otherwise. */
export const nextSent = (sent: Sent | null, text: string, make: () => string): Sent => (sent?.text === text ? sent : { id: make(), text });

/** What this read does to what the page has seen. Only an `open` question is followed; a question of another id replaces it. */
function see(seen: Seen | null, q: Q | null, at: number): Seen | null {
  if (!q) return seen;
  const same = seen?.id === q.id;
  if (q.status === "open") {
    if (!same) return { id: q.id, since: at, stopped: false };
    return !seen.stopped && !q.answer && at >= seen.since + GIVE_UP_MS ? { ...seen, stopped: true } : seen;
  }
  if (!same) return null;
  return !seen.over && (q.status === "answered" || q.status === "failed") ? { ...seen, over: true } : seen;
}

/** Every rule of the asking field, on one read of the thread. The component draws the verdict and applies it; it decides nothing. */
export function judge(i: Input): Verdict {
  const { q, me, sent, text, posting, fresh, lost, at } = i;
  const seen = see(i.seen, q, at);
  const active = q?.status === "posting" || q?.status === "open";
  const quiet = q?.status === "open" && !q.answer;
  const still = quiet && seen?.stopped === true;
  const v: Verdict = { line: "", bad: false, settled: false, clear: false, restore: false, poll: false, deadline: null, seen };
  let waiting = false;

  const mine = !!sent && !!q && q.id === sent.id && q.by === me;
  if (posting) { v.line = SENDING; waiting = true; }
  else if (sent && !fresh && !(mine && (q?.status === "open" || q?.status === "answered" || q?.status === "failed"))) {
    // A read that began before the POST was over judges nothing, not even an old not_posted (mine open, answered or failed is proof by itself). With the POST lost and nothing
    // better than that, the one sentence of rule 4 stands (unless the read shows mine posting), and the reading goes on.
    waiting = true;
    if (lost && !(mine && q?.status === "posting")) { v.line = MAYBE; v.bad = true; } else v.line = SENDING;
  } else if (sent && !mine) { v.line = MAYBE; v.bad = true; }
  else if (sent && q?.status === "posting") { v.line = SENDING; waiting = true; }
  else if (sent && q?.status === "not_posted") { v.line = NOT_POSTED; v.bad = true; v.restore = text.trim() === ""; }
  else {
    // Without sent, or mine and open, answered or failed (a status this page does not know settles nothing).
    if (sent && (q?.status === "open" || q?.status === "answered" || q?.status === "failed")) { v.settled = true; v.clear = text.trim() === sent.text; }
    else if (sent) waiting = true;
    v.line = still ? STILL : q === null && seen && !seen.over ? GONE : said(q);
  }
  v.poll = waiting || (active && !still);
  v.deadline = quiet && seen && !seen.stopped ? seen.since + GIVE_UP_MS : null;
  return v;
}
