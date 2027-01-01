import { describeFix } from "./fixes";

export { describeFix };

/** The headline the agent wrote, whole; else "KubernetesPodCrashLooping", "shop" as words, acronyms whole, the namespace after "in". */
export function titleOf(i: { alertname: string; namespace: string | null; headline?: string | null }): string {
  if (i.headline?.trim()) return i.headline.trim();
  const name = i.alertname.trim();
  const ns = i.namespace?.trim();
  const base = name ? (name.includes(" ") ? raise(name) : words(name)) : "Unnamed alert";
  return ns ? `${base} in ${ns}` : base;
}

/** The alert's own name with its namespace, for under a title that is a headline: somebody who searches for the alert recognises it. Null where the title already is the alert's words. */
export const alertLine = (i: { alertname: string; namespace: string | null; headline?: string | null }): string | null =>
  i.headline?.trim() ? [i.alertname, i.namespace].filter(Boolean).join(", ") : null;

const raise = (s: string) => s[0]!.toUpperCase() + s.slice(1);

// A run of capitals is one word unless the last of them starts the next word ("APIServer" is API, Server).
// Digits belong to the word they lead ("5xx"), or sit inside a lowercase one ("k8s") or after a mixed acronym ("IPv4").
const TOKEN = /\p{Lu}{2,}\p{Ll}\d+|\p{Ll}+\d+\p{Ll}*|\p{Lu}+(?!\p{Ll})|\p{Lu}?\p{Ll}+|\d+\p{Ll}*/gu;
function words(name: string): string {
  const tokens = name.match(TOKEN);
  if (!tokens) return raise(name);
  const acronym = (t: string) => /^\p{Lu}{2,}$/u.test(t) || /^\p{Lu}{2,}\p{Ll}\d+$/u.test(t);
  return raise(tokens.map((t) => (acronym(t) ? t : t.toLowerCase())).join(" "));
}

const HEADING = /^\s*#+\s/;
const BOLD_LINE = /^\s*\*[^*]+\*\s*$/;
const LIST_MARK = /^\s*(?:[-*•]|\d+[.)])\s+/;
const SHORTCODE = /(^|\s):[a-z][a-z0-9_+-]*:(?=\s|$)/gi;
const CLOSERS = "[\"')\\]\u201d\u2019\u00bb]*";
const NOT_AN_END = /\b(?:e\.g|i\.e)$/i;

// Where a step may begin: after the end of a sentence, or of the source that closes a step (`— _tool_`, with or without a `target`).
const STEP_AFTER = new RegExp(`(?:[.!?]${CLOSERS}|[—–]\\s+_\\S+_(?:\\s+\`[^\`]*\`)?)$`);

/**
 * The steps of a causal chain, on lines of their own or run together on one. A number is a step's number only when
 * it is the next one in the row (1, 2, 3 …) and stands at the start of the text, of a line, or after the end of a
 * sentence or of a source; one at the very end with nothing after it goes whatever it is. Every other number
 * ("exit code 137.", "count is 5.", "1.8.2.") is part of the text.
 */
function stepsOf(text: string): string[] {
  const out: string[] = [];
  let next = 1;
  let from = 0;
  for (const m of text.matchAll(/(?<![\w.])(\d+)\.(?=\s|$)/g)) {
    const before = text.slice(0, m.index).trimEnd();
    const opens = before === "" || text[m.index - 1] === "\n" || STEP_AFTER.test(before);
    const last = /^\s*$/.test(text.slice(m.index + m[0].length));
    if (!opens || !(Number(m[1]) === next || last)) continue;
    if (Number(m[1]) === next) next++;
    out.push(text.slice(from, m.index));
    from = m.index + m[0].length;
  }
  return [...out, text.slice(from)].flatMap((s) => s.split("\n"));
}

/**
 * Two sentences of what an analysis found, from a causal chain ("1. *Symptom:* … — _tool_ `ns/res`\n2. *Because:* …"):
 * the citation of the tool goes, the numbers of the steps go, and a step is a sentence.
 */
export function causeOf(rootCause: string, sentences = 2, max = 320): string {
  // Cut first, as the page's lede does: two sentences never need more.
  const steps = stepsOf(rootCause.slice(0, 4000)).map((l) => l.replace(/(?<!\s)\s+[—–]\s+_[^\n]*$/, "").trim()).filter(Boolean);
  return firstSentences(steps.map((l) => (/[.!?]$/.test(l) ? l : `${l}.`)).join("\n"), sentences, max);
}

// Marks come off the words and never out of code: the star of `kube-apiserver-*` is the name's.
const marks = (t: string) => t.replace(/\*\*?([^*\n]+)\*\*?/g, "$1").replace(/(^|[^\w])_([^_\n]+)_(?=$|[^\w])/g, "$1$2");

function plain(line: string): string {
  return line.replace(HEADING, "").replace(LIST_MARK, "").replace(SHORTCODE, "$1")
    .replace(/<([^|>]*)\|([^>]*)>/g, "$2").replace(/<(https?:[^>]*)>/g, "$1")
    .split(/(`[^`\n]+`)/).map((seg, i) => (i % 2 ? seg.slice(1, -1) : marks(seg))).join("").replace(/\s+/g, " ").trim();
}

// The first sentence of an analysis: markup off, never cut inside a word, at most `max` characters.
export const firstSentence = (text: string, max = 160): string => firstSentences(text, 1, max);

/** The first `n` sentences, by the same rules. */
export function firstSentences(text: string, n: number, max: number): string {
  const lines = text.split("\n").filter((l) => l.trim());
  // A heading says what the text is about, not what it says: it goes while something follows it.
  const body = lines.findIndex((l) => !HEADING.test(l) && !BOLD_LINE.test(l));
  const flat = lines.slice(Math.max(body, 0)).map(plain).filter(Boolean).join(" ");
  return cut(flat.slice(0, end(flat, n)), max);
}

function end(s: string, n: number): number {
  let left = n;
  for (const m of s.matchAll(new RegExp(`[.!?]+${CLOSERS}(?=\\s|$)`, "g"))) {
    // only the last few characters decide "e.g" and "i.e": the whole head each time made a run of dots quadratic
    if (!NOT_AN_END.test(s.slice(Math.max(0, m.index - 4), m.index)) && --left === 0) return m.index + m[0].length;
  }
  return s.length;
}

function cut(s: string, max: number): string {
  if (s.length <= max) return s;
  let head = s.slice(0, max - 1);
  // never half of a surrogate pair
  if (/[\ud800-\udbff]$/.test(head)) head = head.slice(0, -1);
  const at = s[max - 1] === " " ? head.length : head.lastIndexOf(" ");
  return `${(at > 0 ? head.slice(0, at) : head).trimEnd()}…`;
}
