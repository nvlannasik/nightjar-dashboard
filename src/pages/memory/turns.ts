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
export type Cut = { kind: "alert" | "person" | "plain"; before: string; text: string };

export function cutTurn(text: string): Cut {
  const src = text.indexOf(SOURCE);
  const usr = text.indexOf(USER);
  if (src >= 0 && (usr < 0 || src < usr)) {
    // The composed head ends at the one rule. Two rules cannot be told apart from an alert's own text: it is shown whole then.
    // shortcut: with no timeline, a rule inside the alert's own text is taken for the head's, and the words before it are folded, not lost.
    const rule = text.indexOf(RULE, src);
    if (rule >= 0 && text.indexOf(RULE, rule + 1) < 0) return { kind: "alert", before: text.slice(0, rule).trimEnd(), text: text.slice(rule + RULE.length) };
    return { kind: "alert", before: text.slice(0, src).trimEnd(), text: text.slice(src) };
  }
  if (usr >= 0) {
    const line = text.indexOf("\n", usr);
    if (line >= 0 && text.slice(line + 1).trim() !== "") return { kind: "person", before: text.slice(0, line).trimEnd(), text: text.slice(line + 1) };
  }
  return { kind: "plain", before: "", text };
}
