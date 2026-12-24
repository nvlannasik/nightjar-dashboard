import { oneLineFence, type RcaField } from "./rca";

// The headings of the template's sections, as the page says them (keys: the model's title, lower-cased).
export const HEADINGS = new Map(Object.entries({
  "tl;dr": "In short", "impact if unresolved": "If nothing is done", "recommended actions": "What to do", runbook: "Runbook",
  "root cause": "Why it happens", evidence: "Evidence", "ruled out": "Ruled out",
}));

const RULE = /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/;
const FENCE = /^\s*```/;
const HEADING = /^\s*\*([^*\n]+)\*\s*$/;
const NOTE = /^\s*⚠/;
// A verdict with its label, however it is dressed: marks, arrows and emoji before it, bold around it. The colon is required: "Severity is high" is talk.
const VERDICT = /^[^\p{L}\p{N}]*(Severity|Confidence)[\s*_`]*:[\s*_]*(\S.*)$/iu;
// What a rating begins with: marks and emoji, then a level. Anything else after the label is talk.
const LEVEL = /^[^\p{L}\p{N}]*(?:critical|high|medium|low|unknown)\b/iu;

export type Report = {
  /** The whole text, rules removed: what a text with no report in it is shown as. */
  all: string;
  /** The text from the first heading of the template on; the whole text (rules removed) when it has none. */
  report: string;
  /** What stood before that heading, and what the page does with it. */
  note: string;
  rated: RcaField[];
  before: string;
};

const title = (line: string) => HEADINGS.has(HEADING.exec(line)?.[1]!.replace(/^[^\p{L}\p{N}]+/u, "").trim().toLowerCase() ?? "");

/**
 * Splits what a model wrote before its report from the report. One pass. A line that is only a rule is dropped, anywhere
 * outside a fence. Before the first heading of the template: a first line with a warning is the agent's own note, a
 * labelled severity or confidence is rated, every other line is kept (`before`).
 */
export function splitReport(raw: string): Report {
  const kept: string[] = [];
  let first = -1;
  let fenced = false;
  for (const line of raw.replace(/\r\n?/g, "\n").split("\n")) {
    if (FENCE.test(line)) { if (fenced || !oneLineFence(line)) fenced = !fenced; }
    else if (!fenced && RULE.test(line)) continue;
    if (first < 0 && !fenced && !FENCE.test(line) && title(line)) first = kept.length;
    kept.push(line);
  }
  if (first < 0) return { all: kept.join("\n"), report: kept.join("\n"), note: "", rated: [], before: "" };
  const rest: string[] = [];
  const noteLines: string[] = [];
  const rated: RcaField[] = [];
  let noting = NOTE.test(kept[0] ?? "");
  let inFence = false;
  for (const line of kept.slice(0, first)) {
    // What stands in a fence is code, not a rating.
    if (FENCE.test(line) && (inFence || !oneLineFence(line))) inFence = !inFence;
    const v = inFence || FENCE.test(line) ? null : VERDICT.exec(line);
    if (noting && line.trim() !== "") noteLines.push(line);
    else if (v && LEVEL.test(v[2]!)) rated.push({ label: v[1]![0]!.toUpperCase() + v[1]!.slice(1).toLowerCase(), value: v[2]!.replace(/[\s*_]+$/, "") });
    else rest.push(line);
    if (noting && line.trim() === "") noting = false;
  }
  return { all: kept.join("\n"), report: kept.slice(first).join("\n"), note: noteLines.join("\n"), rated, before: rest.join("\n").trim() };
}
