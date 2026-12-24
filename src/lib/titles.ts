import { describeFix } from "./fixes";

export { describeFix };

/** "KubernetesPodCrashLooping", "shop" as a title: words, acronyms whole, the namespace after "in". */
export function titleOf(i: { alertname: string; namespace: string | null }): string {
  const name = i.alertname.trim();
  const ns = i.namespace?.trim();
  const base = name ? (name.includes(" ") ? raise(name) : words(name)) : "Unnamed alert";
  return ns ? `${base} in ${ns}` : base;
}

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

/**
 * Two sentences of what an analysis found, from a causal chain ("1. *Symptom:* … — _tool_ `ns/res`\n2. *Because:* …"):
 * the citation of the tool goes, and a step is a sentence.
 */
export function causeOf(rootCause: string, sentences = 2, max = 320): string {
  // A step number is not a sentence: steps are cut at their numbers, on one line or on several, and the numbers go.
  const steps = rootCause.split(/\n|\s(?=\d+\.\s)/).map((l) => l.replace(/(?<!\s)\s+[—–]\s+_[^\n]*$/, "").replace(/^\s*\d+[.)]\s+/, "").trim()).filter(Boolean);
  return firstSentences(steps.map((l) => (/[.!?]$/.test(l) ? l : `${l}.`)).join("\n"), sentences, max);
}

const HEADING = /^\s*#+\s/;
const BOLD_LINE = /^\s*\*[^*]+\*\s*$/;
const LIST_MARK = /^\s*(?:[-*•]|\d+[.)])\s+/;
const SHORTCODE = /(^|\s):[a-z][a-z0-9_+-]*:(?=\s|$)/gi;
const CLOSERS = "[\"')\\]\u201d\u2019\u00bb]*";
const NOT_AN_END = /\b(?:e\.g|i\.e)$/i;

function plain(line: string): string {
  return line.replace(HEADING, "").replace(LIST_MARK, "").replace(SHORTCODE, "$1")
    .replace(/<([^|>]*)\|([^>]*)>/g, "$2").replace(/<(https?:[^>]*)>/g, "$1")
    .replace(/`([^`\n]+)`/g, "$1").replace(/\*\*?([^*\n]+)\*\*?/g, "$1")
    .replace(/(^|[^\w])_([^_\n]+)_(?=$|[^\w])/g, "$1$2").replace(/\s+/g, " ").trim();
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
    if (!NOT_AN_END.test(s.slice(0, m.index)) && --left === 0) return m.index + m[0].length;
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
