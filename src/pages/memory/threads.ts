import type { components } from "../../api/schema";
import { fmtDuration, fmtInt } from "../../lib/format";
import { count } from "../../lib/words";
import { titleOf } from "../../lib/titles";

type Incident = components["schemas"]["ThreadIncident"];

/** The most threads the agent lists in one answer (its own bound). */
export const THREAD_LIMIT = 100;
/** A Slack message timestamp: anything else cannot be a thread, and is "not found" before any request. */
export const THREAD_TS = /^\d{1,12}\.\d{1,9}$/;

export const threadHref = (ts: string): string => `/memory/threads/${encodeURIComponent(ts)}`;

/** When a thread began: its timestamp is Slack's, seconds since 1970. */
export const startedAt = (ts: string): string => new Date(Number(ts.split(".")[0]) * 1000).toISOString();

/** What the thread is about: the incident's title, or that there is none (a thread nobody opened an incident for is a question). */
export const aboutThread = (i: Incident | null): string => (i ? titleOf({ alertname: i.alertname, namespace: null, headline: i.headline }) : "A question, no incident");

export const incidentLine = (i: Incident): string => `Incident #${i.id}, ${i.alertname}, ${i.resolved ? "resolved" : "open"}`;

// No time is "when the agent restarts" only for an agent that keeps conversations in its own process; for a store it is not known.
const noTime = (inMemory: boolean, unknown: string): string => (inMemory ? "when the agent restarts" : unknown);

/** How long a conversation has left, for the list. */
export function leftWords(ttl: number | null, inMemory: boolean): string {
  if (ttl === null) return noTime(inMemory, "time left not known");
  if (ttl < 60) return "under a minute left";
  if (ttl < 3600) return `${Math.floor(ttl / 60)} min left`;
  return `${fmtDuration(ttl * 1000)} left`;
}

/** "The agent holds four conversations", "…100 or more conversations", "Nothing is held by this process". */
export function threadsSaid(items: { ttl_seconds: number | null }[], inMemory: boolean): { title: string; lede: string } {
  const n = items.length;
  const own = "They are kept in this agent's own memory, so they are lost when it restarts.";
  const ttls = items.flatMap((t) => (t.ttl_seconds === null ? [] : [t.ttl_seconds]));
  if (n === 0) return inMemory ? { title: "Nothing is held by this process", lede: `${own} A restart empties them.` } : { title: "The agent holds no conversation", lede: "A conversation is kept for a while after its last message, and then forgotten." };
  const title = `The agent holds ${n >= THREAD_LIMIT ? `${fmtInt(n)} or more conversations` : n === 1 ? "one conversation" : `${n <= 10 ? count(n).toLowerCase() : fmtInt(n)} conversations`}`;
  const time = ttls.length === 0 ? (inMemory ? "" : "How long they are kept is not known.")
    : n === 1 ? `It has ${fmtDuration(ttls[0]! * 1000)} left.`
    : `The most time left is ${fmtDuration(Math.max(...ttls) * 1000)} and the least is ${fmtDuration(Math.min(...ttls) * 1000)}. When the time is out the conversation is forgotten.`;
  return { title, lede: [inMemory ? own : "", time, n >= THREAD_LIMIT ? `The newest ${THREAD_LIMIT} are listed.` : ""].filter(Boolean).join(" ") };
}

/** The same, for the pane: when the conversation is forgotten. */
export const forgottenWords = (ttl: number | null, inMemory: boolean): string =>
  ttl === null ? noTime(inMemory, "not known") : ttl < 60 ? "in under a minute" : `in ${fmtDuration(ttl * 1000)}`;
