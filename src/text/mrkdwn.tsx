import { Fragment } from "react";
import type { ReactNode } from "react";

// The text here is untrusted (a model wrote it, partly from log lines anyone's workload can
// print), so nothing becomes a string of HTML: every function returns text nodes and a fixed set
// of elements. TS's "escape, then add tags" is "split, then map" here.

export type Rule = [re: RegExp, tag: "strong" | "em", closer?: RegExp];
const OPEN = { strong: "\u0000", em: "\u0002" };
const CLOSE = { strong: "\u0001", em: "\u0003" };
const TAG = ["strong", "strong", "em", "em"] as const;

// A lazy span that may contain its own delimiter (`_([^\n]+?)_`) rescans to the end of the line
// from every opener that has no closer: quadratic on ` _a _a _a …`. No opener after the line's last
// valid closer can match, and every one before it does, so marking only up to that closer (plus
// the one character its lookahead reads) finds the same matches in linear time. A line has no
// match across a newline, so the string is cut into lines; a line start stands in for the `\n`
// that was the opener's prefix.
function markUpToLastCloser(line: string, mark: (t: string) => string, closer: RegExp): string {
  let last = -1;
  for (const m of line.matchAll(closer)) last = m.index;
  return last < 0 ? line : mark(line.slice(0, last + 2)) + line.slice(last + 2);
}

/**
 * Emphasis as TS applied it: each rule, in order, over the whole string, so an italic may span a
 * bold run. A rule's regex has two groups (what precedes, the emphasised text). The passes mark
 * the string with four control characters, which a model's text cannot carry (they become U+FFFD
 * first); one walk then turns the marks into elements, `leaf` mapping each run of plain text. shortcut: a close whose open was already
 * closed by an outer close is dropped, the text stays; no TS case produces one.
 */
export function weave(text: string, rules: Rule[], leaf: (text: string) => ReactNode = (t) => t): ReactNode {
  // eslint-disable-next-line no-control-regex -- the marks ARE control characters
  let s = text.replace(/[\u0000-\u0003]/g, "�");
  for (const [re, tag, closer] of rules) {
    const mark = (t: string): string => t.replace(re, (_m, pre: string, body: string) => pre + OPEN[tag] + body + CLOSE[tag]);
    s = closer ? s.split("\n").map((line) => markUpToLastCloser(line, mark, closer)).join("\n") : mark(s);
  }
  type Frame = { tag: "strong" | "em" | null; kids: ReactNode[] };
  const stack: Frame[] = [{ tag: null, kids: [] }];
  const fold = (): void => {
    const f = stack.pop()!;
    const Tag = f.tag!;
    const top = stack[stack.length - 1]!;
    top.kids.push(<Tag key={top.kids.length}>{f.kids}</Tag>);
  };
  // eslint-disable-next-line no-control-regex
  for (const piece of s.split(/([\u0000-\u0003])/)) {
    const top = stack[stack.length - 1]!;
    if (piece.length === 1 && piece < "\u0004") {
      const n = piece.charCodeAt(0);
      if (n % 2 === 0) stack.push({ tag: TAG[n]!, kids: [] });
      else {
        const at = stack.findLastIndex((f) => f.tag === TAG[n]);
        while (at > 0 && stack.length > at) fold();
      }
    } else if (piece) top.kids.push(leaf(piece));
  }
  while (stack.length > 1) fold();
  return <>{stack[0]!.kids}</>;
}

const CODE = /(`[^`\n]+`)/;
const isCode = (part: string): boolean => part.length > 2 && part.startsWith("`") && part.endsWith("`");

// The italic rule is bounded on both sides on purpose: half the identifiers on these pages are
// snake_case, and an unbounded /_(.+?)_/ turns `k8s_list_pods` into k8s<em>list</em>pods. An
// underscore with a letter on its left cannot open emphasis. The span may CONTAIN underscores,
// because the template italicises a tool name: `_k8s_list_pods_`.
const MRKDWN: Rule[] = [
  [/()\*([^*\n]+)\*/g, "strong"],
  [/(^|[\s([])_([^\n]+?)_(?=$|[\s.,;:!?)\]])/g, "em", /_(?=$|[\s.,;:!?)\]])/g],
];

/** Slack mrkdwn on one line: `*bold*`, `_italic_`, `code`. Code spans come out before emphasis. */
export function inlineMrkdwn(raw: string): ReactNode {
  return raw.split(CODE).map((part, i) =>
    isCode(part) ? <code key={i} translate="no">{part.slice(1, -1)}</code> : <Fragment key={i}>{weave(part, MRKDWN)}</Fragment>,
  );
}

/**
 * One line for an incident LIST. `root_cause` is a numbered causal chain; a list row wants the
 * symptom: step 1 without its number, label or `— _tool_ `ns/res`` citation. Older prose stays whole.
 */
export function incidentSummary(rootCause: string): ReactNode {
  const text = rootCause.trim();
  if (!/^1\.\s/.test(text)) return inlineMrkdwn(text);
  const step = text
    .split(/\n|\s(?=\d+\.\s)/)[0]!
    .replace(/^1\.\s*/, "")
    .replace(/^\*?(?:Symptom|Because):\*?\s*/i, "")
    .replace(/(?<!\s)\s+[—–]\s+_[^\n]*$/, "");
  return inlineMrkdwn(step.trim());
}

/** http(s) URLs in a line become links (a GitOps PR is the result someone wants to open). */
export function Linkified({ text }: { text: string }) {
  return text.split(/(https?:\/\/[^\s<"']+)/).map((part, i) =>
    i % 2 === 1 ? <a key={i} href={part} rel="noreferrer noopener" target="_blank">{part}</a> : part,
  );
}
