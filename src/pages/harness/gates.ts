import type { components } from "../../api/schema";
import { fmtLatency } from "../../lib/format";
import { plural } from "../../lib/words";
import { FATES, KNOWN } from "./words";

type GateRow = components["schemas"]["GateRow"];
type Llm = components["schemas"]["LlmLatency"];

/** One check: what it did over the week and the 30 days (stepping in, never its three fates), and what became of it. */
export type Check = {
  name: string; title: string;
  /** null: this page does not know the check; its name and its outcomes are all it shows. */
  does: string | null;
  d7: number; d30: number;
  /** What became of the times it stepped in, over 30 days, one phrase for each outcome. */
  then: string[];
  /** What it did this week, for the headline. */
  said: (n: number) => string;
};

const isFate = (outcome: string): boolean => outcome in FATES;

/** The checks, one for each name of the rows, busiest over 30 days first; a name or an outcome the map does not know is kept as it is. */
export function checksOf(rows: GateRow[]): Check[] {
  const by = new Map<string, GateRow[]>();
  for (const r of rows) by.set(r.name, [...(by.get(r.name) ?? []), r]);
  const checks = [...by].map(([name, rs]): Check => {
    const known = KNOWN[name];
    const steps = (r: GateRow) => !isFate(r.outcome) && known?.out[r.outcome]?.steps !== false;
    const sum = (k: "d7" | "d30") => rs.filter(steps).reduce((n, r) => n + r[k], 0);
    const mapped = Object.keys(known?.out ?? {});
    // The map's order first, the three fates, then what the map does not know, by name.
    const rank = (o: string) => (mapped.includes(o) ? mapped.indexOf(o) : isFate(o) ? 100 + Object.keys(FATES).indexOf(o) : 1000);
    const then = rs.filter((r) => r.d30 > 0).sort((a, b) => rank(a.outcome) - rank(b.outcome) || (a.outcome < b.outcome ? -1 : 1))
      .flatMap((r): string[] => {
        const say = isFate(r.outcome) ? FATES[r.outcome] : known?.out[r.outcome] ? known.out[r.outcome]!.then : (n: number) => `${n} ${r.outcome}`;
        return say ? [say(r.d30)] : [];
      });
    return { name, title: known?.title ?? name, does: known?.does ?? null, d7: sum("d7"), d30: sum("d30"), then,
      said: known?.said ?? ((n) => `stepped in ${plural(n, "time", "times")} as ${name}`) };
  });
  return checks.sort((a, b) => b.d30 - a.d30 || (a.name < b.name ? -1 : 1));
}

/** A fix refused by `proposal` was also refused by the check that named the rule (or by the dry run): the second count is not told beside the first. */
const countedElsewhere = (c: Check): boolean => c.name === "proposal";
const isRefusalCheck = (c: Check): boolean => c.name.startsWith("remediation-") || c.name === "dry-run";

/** What the page says first: the two checks with the most to say this week, each as a clause of its own with itself as the subject. */
export function sentence(runs7: number, checks: Check[]): string {
  if (runs7 === 0) return "No investigation is on record this week";
  const stepped = checks.filter((c) => c.d7 > 0);
  const pool = stepped.some(isRefusalCheck) ? stepped.filter((c) => !countedElsewhere(c)) : stepped;
  const top = pool.sort((a, b) => b.d7 - a.d7 || (a.name < b.name ? -1 : 1)).slice(0, 2).map((c) => c.said(c.d7));
  if (top.length === 0) return `In ${plural(runs7, "investigation", "investigations")} this week no check had to step in`;
  return `${top[0]!.charAt(0).toUpperCase()}${top[0]!.slice(1)} this week${top[1] ? `, and ${top[1]}` : ""}`;
}

/** How many times the checks stepped in this week. */
export const stepsThisWeek = (checks: Check[]): number => checks.reduce((n, c) => n + c.d7, 0);

export type Lat = { backend: string; calls: number; middle: number; slow: number; says: string; left: number; width: number };

/** The backends' latencies on one scale (the slowest 5% of the slowest backend is the whole track): where the middle stands, and how far the bar reaches. */
export function latencies(llm: Llm[]): Lat[] {
  const scale = Math.max(1, ...llm.map((l) => l.p95_ms));
  const pct = (ms: number) => Math.min(100, Math.max(0, (ms / scale) * 100));
  return llm.map((l) => ({
    backend: l.backend, calls: l.calls, middle: l.p50_ms, slow: l.p95_ms,
    // The slowest 5% of fewer than 20 calls is less than one call: the agent's p95 is then about the slowest one.
    says: l.calls < 20 ? `half under ${fmtLatency(l.p50_ms)}, the slowest took ${fmtLatency(l.p95_ms)}` : `half under ${fmtLatency(l.p50_ms)}, the slowest 5% over ${fmtLatency(l.p95_ms)}`,
    left: pct(l.p50_ms), width: Math.max(0, pct(l.p95_ms) - pct(l.p50_ms)),
  }));
}

/** What a decision of a check was, in a few words, from its outcome (the phrase of the map without its count). */
export function outcomeWords(name: string, outcome: string): string {
  const say = isFate(outcome) ? FATES[outcome] : KNOWN[name]?.out[outcome]?.then;
  if (say) return say(1).replace(/^1 /, "");
  return outcome === "nudge" && KNOWN[name] ? "sent the model back for another round" : outcome;
}

/** A check's decisions where every outcome is a step (the map says so): only then are a day's blocks "times it stepped in". Else they are decisions, a nudge and what became of it being two. */
export const allSteps = (name: string): boolean => {
  const k = KNOWN[name];
  return !!k && Object.values(k.out).every((o) => o.steps !== false && o.then !== null);
};

type Event = components["schemas"]["GateEvent"];
export type Group = { thread: string; incident: number | null; n: number; side: number; at: string; outcomes: [string, number][]; detail: string };

/** The events of one run (a thread, its side investigations included) as one: how many, how many in side investigations, the newest time, the outcomes counted, and the detail they all share. Newest run first. */
export function grouped(events: Event[]): Group[] {
  const by = new Map<string, Event[]>();
  for (const e of events) { const t = e.thread_ts.split("/")[0]!; by.set(t, [...(by.get(t) ?? []), e]); }
  return [...by].map(([thread, es]) => {
    const outcomes = new Map<string, number>();
    es.forEach((e) => outcomes.set(e.outcome, (outcomes.get(e.outcome) ?? 0) + 1));
    const details = new Set(es.map((e) => e.detail));
    return { thread, incident: es.find((e) => e.incident_id !== null)?.incident_id ?? null, n: es.length, side: es.filter((e) => e.thread_ts !== thread).length,
      at: es.reduce((m, e) => (Date.parse(e.created_at) > Date.parse(m) ? e.created_at : m), es[0]!.created_at), outcomes: [...outcomes].sort((a, b) => b[1] - a[1]), detail: details.size === 1 ? [...details][0]! : "" };
  });
}
