import type { components } from "../../api/schema";
import { fmtDayShort } from "../../lib/format";
import { count } from "../../lib/words";
import { caseWords } from "./cases";

type History = components["schemas"]["BenchHistory"];
export type Run = components["schemas"]["BenchRun"];

/** A whole-suite run older than this no longer describes the agent that is deployed. */
export const OLD_AFTER_MS = 14 * 24 * 3600 * 1000;

const time = (r: Run): number => Date.parse(r.at);
/** Newest first; a run whose time cannot be read goes last, in the order it came. */
export const newestFirst = (runs: Run[]): Run[] => [...runs].sort((a, b) => (Number.isFinite(time(b)) ? time(b) : -Infinity) - (Number.isFinite(time(a)) ? time(a) : -Infinity));
/** A whole-suite run has no filter; a spot check is a subset, whose rates are not comparable to a suite's. */
export const isSpot = (r: Run): boolean => !!r.filter;

export type Words = { id: string; words: string | null };
export const named = (id: string): Words => ({ id, words: caseWords(id) });

const tries = (marks: string): { passed: number; of: number } => ({ passed: [...marks].filter((m) => m === ".").length, of: [...marks].length });

/** A case passes every time when it was tried and no try failed. */
export const passesAlways = (marks: string): boolean => marks.length > 0 && !marks.includes("x") && [...marks].every((m) => m === ".");

const upper = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** The agent sends the newest runs, this many at most: a list this long may have older ones behind it. */
export const RUNS_SENT = 20;

/** What the page says first, from the last whole run. */
export function sentence(last: Run | undefined, spots: number): string {
  if (!last) return spots >= RUNS_SENT ? `The newest ${RUNS_SENT} runs are all spot checks` : spots > 0 ? "Only spot checks are on record" : "No benchmark run is on record";
  const ids = [...new Set([...Object.keys(last.marks), ...last.failures.map((f) => f.case)])];
  const n = ids.length;
  const k = ids.filter((id) => passesAlways(last.marks[id] ?? "")).length;
  const num = (x: number) => (x <= 10 ? count(x).toLowerCase() : String(x));
  // A try that never reached the model fails its case in the run's own rate; the sentence says in how many of the others that is so.
  const unrun = ids.filter((id) => !passesAlways(last.marks[id] ?? "") && last.failures.some((f) => f.case === id && f.thrown)).length;
  const also = unrun > 0 ? `; in ${unrun} of ${k === 0 ? "them" : "the others"} a try did not run` : "";
  if (n === 0) return "The last whole run held no case";
  if (k === n) return n === 1 ? "The one case passes every time" : `All ${num(n)} cases pass every time`;
  if (k === 0) return `None of the ${num(n)} cases passes every time${also}`;
  return `${upper(num(k))} of ${num(n)} cases ${k === 1 ? "passes" : "pass"} every time${also}`;
}

/** Points between two shares (0 to 1), as the reader reads them. */
const points = (a: number, b: number): number => Math.round(a * 100) - Math.round(b * 100);
export const pct = (x: number): string => (Number.isFinite(x) ? `${Math.round(Math.min(1, Math.max(0, x)) * 100)}%` : "");

export type Fact = { name: string; value: string; change?: string; way?: "better" | "worse" };

const axis = (r: Run, name: string): { passed: number; seen: number } | undefined => r.axes.find((a) => a.name === name);
/** The shelf: two rates of the last whole run, with how they moved against the run before it (only a run of the same tries and cases), and two axes. */
export function facts(last: Run, before: Run | undefined): Fact[] {
  // Only the cases both runs had are compared, and only runs of as many tries.
  const common = before && before.attempts === last.attempts ? Object.keys(last.marks).filter((id) => Object.hasOwn(before.marks, id) && last.marks[id] !== "" && before.marks[id] !== "") : [];
  const same = common.length > 0;
  const share = (r: Run, ok: (m: string) => boolean): number => common.filter((id) => ok(r.marks[id]!)).length / common.length;
  const every = (m: string) => passesAlways(m);
  const first = (m: string) => m.startsWith(".");
  const move = (a: number, b: number): Pick<Fact, "change" | "way"> => {
    const d = points(a, b);
    return d === 0 ? { change: "as before" } : { change: `${d > 0 ? "up" : "down"} ${Math.abs(d)} ${Math.abs(d) === 1 ? "point" : "points"}`, way: d > 0 ? "better" : "worse" };
  };
  const ax = (label: string, name: string): Fact => {
    const a = axis(last, name);
    if (!a) return { name: label, value: "", change: "not scored in this run" };
    return a.seen === 0 ? { name: label, value: "", change: "nothing to score" } : { name: label, value: `${a.passed} of ${a.seen}` };
  };
  return [
    { name: "Right every time", value: pct(last.pass_hat_k), ...(same ? move(share(last, every), share(before!, every)) : {}) },
    { name: "Right at first", value: pct(last.pass_1), ...(same ? move(share(last, first), share(before!, first)) : {}) },
    ax("Backed by evidence", "grounding"), ax("Fixes judged right", "proposal"),
  ];
}

export type Row = { id: string; marks: (string | null)[]; failed: boolean };
/** The cases of the last `n` whole runs, one row each, oldest run first in `columns`. Cases that ever failed (in any run read) come first, worst first. */
export function table(h: History, n = 3): { columns: Run[]; rows: Row[] } {
  const runs = newestFirst(h.runs);
  const columns = runs.filter((r) => !isSpot(r)).slice(0, n).reverse();
  const ids = new Set(columns.flatMap((r) => [...Object.keys(r.marks), ...r.failures.map((f) => f.case)]));
  const failedEver = (id: string) => runs.some((r) => (r.marks[id] ?? "").includes("x") || r.failures.some((f) => f.case === id));
  const rate = new Map(h.by_case.map((c) => [c.id, c.attempts > 0 ? c.passed / c.attempts : 0]));
  const rows = [...ids].map((id): Row => ({ id, failed: failedEver(id), marks: columns.map((r) => (Object.hasOwn(r.marks, id) ? r.marks[id]! : null)) }));
  return { columns, rows: rows.sort((a, b) => Number(b.failed) - Number(a.failed) || (rate.get(a.id) ?? 0) - (rate.get(b.id) ?? 0) || (a.id < b.id ? -1 : 1)) };
}

export type Kind = "pass" | "fail" | "thrown";
/** Each try of a case in a run: passed, failed, or never reached the model (the run's failures say which). */
export const triesOf = (r: Run, id: string, marks: string): Kind[] =>
  [...marks].map((m, i) => (m === "." ? "pass" : r.failures.some((f) => f.case === id && f.attempt === i + 1 && f.thrown) ? "thrown" : "fail"));

/** What a cell says to a screen reader: how many tries passed, and how many did not run. */
export function triesWords(kinds: Kind[]): string {
  const thrown = kinds.filter((k) => k === "thrown").length;
  return `${kinds.filter((k) => k === "pass").length} of ${kinds.length} passed${thrown > 0 ? `, ${thrown} did not run` : ""}`;
}

export type Why = { id: string; reasons: string[]; attempts: number[]; thrown: boolean };
/** The last run's failures: one finding for each case and set of reasons, with the tries it happened in. */
export function whyLost(r: Run): Why[] {
  const found = new Map<string, Why>();
  for (const f of r.failures) {
    const key = `${f.case}\u0000${f.thrown}\u0000${f.reasons.join("\u0000")}`;
    const hit = found.get(key);
    if (hit) hit.attempts.push(f.attempt);
    else found.set(key, { id: f.case, reasons: f.reasons, attempts: [f.attempt], thrown: f.thrown });
  }
  return [...found.values()].map((w) => ({ ...w, attempts: w.attempts.sort((a, b) => a - b) }));
}

/** A spot check in a line: what it covered and how many tries passed (never a rate). */
export function spotLine(r: Run): { when: string; scope: string; says: string } {
  const all = Object.values(r.marks).map(tries);
  const passed = all.reduce((n, t) => n + t.passed, 0);
  const of = all.reduce((n, t) => n + t.of, 0);
  const cases = Object.keys(r.marks).length;
  return { when: Number.isFinite(time(r)) ? fmtDayShort(new Date(r.at).toISOString().slice(0, 10)) : r.at, scope: r.filter ?? "", says: `${cases} ${cases === 1 ? "case" : "cases"}, ${passed} of ${of} tries passed` };
}

/** A configuration's backends as names only ("a (model-1), b (model-2)" is "a, b"). */
export const shortBackends = (s: string): string => s.split(/\),\s*/).map((p) => p.replace(/\s*\(.*$/, "").trim()).filter(Boolean).join(", ") || s;
