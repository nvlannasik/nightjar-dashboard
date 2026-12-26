// What the agent stores as the text of a user turn: the time context, maybe a staleness notice, maybe a follow-up line, then
// either an alert (the source marker, maybe a repeat notice, maybe the timeline and recalled incidents, `---`, the alert's text)
// or a person's message (maybe a tour's data and `---`, one marker line, what they typed). Every search here is an indexOf:
// linear on any text, never a pattern that can backtrack.
const SOURCE = "[SOURCE: Alertmanager webhook";
const USER = "[USER MESSAGE";
const RULE = "\n\n---\n\n";
const NOTICES = ["[TIME BUDGET REACHED", "[TOOL BUDGET REACHED", "[ITERATION LIMIT REACHED"];

/** A user turn that is the harness' own notice to the model (the budget is spent), not anybody's words. */
export const isHarnessNotice = (text: string): boolean => NOTICES.some((n) => text.startsWith(n));

/** `before`: what the harness put in front, folded; `text`: what is shown. Nothing is dropped: both are slices of the stored text. */
/** `related`: the agent's own question about an alert merged into the incident; `harness`: another turn the agent wrote without a marker. */
export type Cut = { kind: "alert" | "person" | "related" | "harness" | "plain"; before: string; text: string };

const TIME = "[TIME CONTEXT";
const TIME_LAST = "\nLoki default range:";

/** What the composed head of an alert goes on with after the source marker line: a repeat notice, then a timeline or a recall. */
function headFollows(text: string, src: number): boolean {
  let at = text.indexOf("\n\n", src);
  if (at < 0) return false;
  at += 2;
  if (text.startsWith("[RECURRENCE", at)) {
    at = text.indexOf("\n\n", at);
    if (at < 0) return false;
    at += 2;
  }
  return text.startsWith("[CHANGE TIMELINE", at) || text.startsWith("## ", at);
}

/** A turn the agent wrote with no marker (it asks a question of its own): it begins with the time context, which no person's message does. */
function ownTurn(text: string): Cut | null {
  if (!text.startsWith(TIME)) return null;
  const last = text.indexOf(TIME_LAST);
  const end = last < 0 ? -1 : text.indexOf("\n", last + 1);
  const rel = text.indexOf("Related alert ", end < 0 ? 0 : end);
  if (rel >= 0) return { kind: "related", before: text.slice(0, rel).trimEnd(), text: text.slice(rel) };
  if (end < 0 || text.slice(end).trim() === "") return { kind: "harness", before: "", text };
  return { kind: "harness", before: text.slice(0, end).trimEnd(), text: text.slice(end).replace(/^\n+/, "") };
}

export function cutTurn(text: string): Cut {
  const src = text.indexOf(SOURCE);
  const usr = text.indexOf(USER);
  if (src >= 0 && (usr < 0 || src < usr)) {
    // The composed head ends at the one rule. Two rules cannot be told apart from an alert's own text: it is shown whole then.
    const rule = headFollows(text, src) ? text.indexOf(RULE, src) : -1;
    if (rule >= 0 && text.indexOf(RULE, rule + 1) < 0) return { kind: "alert", before: text.slice(0, rule).trimEnd(), text: text.slice(rule + RULE.length) };
    return { kind: "alert", before: text.slice(0, src).trimEnd(), text: text.slice(src) };
  }
  if (usr >= 0) {
    const line = text.indexOf("\n", usr);
    if (line >= 0 && text.slice(line + 1).trim() !== "") return { kind: "person", before: text.slice(0, line).trimEnd(), text: text.slice(line + 1) };
  }
  return ownTurn(text) ?? { kind: "plain", before: "", text };
}
