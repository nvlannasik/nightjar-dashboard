import { fmtElapsed } from "./format";
const NAMES = ["One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];

/** A small count in a sentence: a word up to ten, then digits. */
export const count = (n: number): string => NAMES[n - 1] ?? String(n);

/** A read older than this no longer says that all is quiet: it says what it knew then. */
export const QUIET_FOR_MS = 5 * 60_000;

/** What the Overview says first: how many are open and how many wait for a person. `ageMs`: how old the read is. */
export function openSentence(open: number, waiting: number, ageMs = 0): string {
  if (open <= 0) return ageMs > QUIET_FOR_MS ? `Nothing was open ${fmtElapsed(ageMs)} ago.` : "All quiet. Nothing is open.";
  const are = `${count(open)} ${open === 1 ? "incident is" : "incidents are"} open`;
  if (waiting <= 0) return `${are}.`;
  if (waiting >= open) return `${are} and waiting for you.`;
  return `${are}. ${count(waiting)} ${waiting === 1 ? "is" : "are"} waiting for you.`;
}
