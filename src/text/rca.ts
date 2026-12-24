// Ported unchanged from the TS dashboard's rca.ts (the agent has a Go twin of this parser).
//
// The RCA is the one field a model WROTE rather than measured, in Slack mrkdwn: bold is a single
// asterisk, italic is _underscores_, code is `backticks`, blocks are ``` fences, bullets are the
// • character, and sections are announced by a line that is entirely one bold run
// (`*📍 Root Cause*`). A markdown parser would read almost none of that correctly.
//
// It degrades instead of guessing: a body that does not look like the template parses to null and
// the page shows it plainly. A model that ignores the format loses its formatting, never its text.

export interface RcaField { label: string; value: string }
export interface RcaRow { left: string; right: string }
export interface RcaBlock { code: boolean; text: string }
export type RcaBody =
  | { kind: "prose"; blocks: RcaBlock[] }
  | { kind: "list"; lead: string; items: string[] }
  | { kind: "rows"; lead: string; columns: [string, string]; rows: RcaRow[] };
export interface RcaSection {
  /** "" for anything the model wrote before its first section header. */
  title: string;
  body: RcaBody;
}
export interface Rca { fields: RcaField[]; sections: RcaSection[] }

// A line that is entirely one bold run opens a section. A bold run whose text ends in a colon,
// with content after it, is a field (`*🔴 Severity:* \`Critical\``): anchoring the colon right
// before the closing asterisk keeps `*Impact: what breaks*` a heading.
const HEADING = /^\*([^*\n]+)\*$/;
const FIELD = /^\*([^*\n]+?):\*\s*([^\n]+)$/;
// FIELD stays strict, but the model writes Severity in at least five shapes (`🔴 Severity: *Critical*`,
// `🔴 Severity: Critical`, `*🟡 Severity: Medium*`, ...). Severity and Confidence are the only
// two labels the template defines as fields, so they are matched by name.
const VERDICT_FIELD = /^[*_`]*(?![*_`])\s*(?!\s)[^\w\s]*(?![^\w\s])\s*(Severity|Confidence)\s*:?\s*[*_`\s]*(?![*_`\s])((?:[^\n]*[^*_`\s])?)[*_`\s]*$/i;
// `[^\n]`, not `.`: a U+2028 in a line would end `.` early and hide the fence or make the match quadratic.
const FENCE = /^\s*```([^\n]*)$/;
// Three backticks, text, three backticks on one line: a code block of its own, not an opening.
const ONE_LINE_FENCE = /^\s*```([^\n]+?)```\s*$/;
const LANGUAGE = /^[a-z0-9]*$/;
export const oneLineFence = (line: string): string | null => ONE_LINE_FENCE.exec(line)?.[1]!.trim() || null;
// Group 1 is a bullet marker, group 2 an ordinal: which one matched decides whether the section
// is a set of facts or a sequence of steps. `-` and `*` are not mrkdwn bullets but models use them.
const MARK = /^\s*(?:([•‣▪·])[ \t]*|([-*+])[ \t]+|(\d+)[.)][ \t]+)/;
// The separator between a claim and its source. Only the first one in a line splits.
const SPLIT = /(?<!\s)\s+[—–]\s+|(?<!\s)\s+--?\s+/;
// `N. *Immediate:* …`: the label is the horizon, the rest is the action.
const STEP_LABEL = /^\*([^*\n]+?):?\*\s*([^\n]*)$/;

// Column headers for the sections the template names (keys: title, emoji stripped, lowercased).
// An unrecognised section never invents headers: it renders as a list.
const COLUMNS: Record<string, [string, string]> = {
  evidence: ["Finding", "Source"],
  "ruled out": ["Hypothesis", "Why it was excluded"],
  "recommended actions": ["Horizon", "Action"],
  "root cause": ["Step", "Evidence"],
};

// Section titles and field labels arrive with a leading emoji: signal in Slack, decoration here.
// Stripped for display, never used for matching.
const clean = (s: string): string => s.replace(/^[^\p{L}\p{N}]+/u, "").trim() || s.trim();
const blank = (s: string): boolean => s.trim() === "";

function trimBlank(lines: string[]): string[] {
  let a = 0;
  let b = lines.length;
  while (a < b && blank(lines[a]!)) a++;
  while (b > a && blank(lines[b - 1]!)) b--;
  return lines.slice(a, b);
}

// Splits a section body at its ``` fences. Inside a fence nothing is a bullet, heading or
// emphasis; an unclosed fence leaves its tail as code, the reading that loses least.
function toBlocks(lines: string[]): RcaBlock[] {
  const blocks: RcaBlock[] = [];
  let buf: string[] = [];
  let code = false;
  const flush = (): void => {
    const body = trimBlank(buf);
    if (body.length > 0) blocks.push({ code, text: body.join("\n") });
    buf = [];
  };
  for (const line of lines) {
    const f = FENCE.exec(line);
    if (!f) {
      buf.push(line);
      continue;
    }
    flush();
    const one = code ? null : oneLineFence(line);
    if (one) {
      blocks.push({ code: true, text: one });
      continue;
    }
    // Text on a fence line is kept: after a closing fence it is plain text again, and after an
    // opening one it is the block's first line unless it is only a language word.
    const rest = f[1]!.trim();
    code = !code;
    if (rest && (!code || !LANGUAGE.test(rest))) buf.push(rest);
  }
  flush();
  return blocks;
}

function splitOnce(s: string): RcaRow {
  const m = SPLIT.exec(s);
  return m ? { left: s.slice(0, m.index).trim(), right: s.slice(m.index + m[0].length).trim() } : { left: s.trim(), right: "" };
}

function classify(key: string, lines: string[]): RcaBody {
  const blocks = toBlocks(lines);
  // A section carrying a code fence stays prose: tabulating around a stack trace means deciding
  // which of its lines are cells.
  if (blocks.length !== 1 || blocks[0]!.code) return { kind: "prose", blocks };

  const lead: string[] = [];
  const items: string[] = [];
  let ordered = false;
  for (const line of blocks[0]!.text.split("\n")) {
    const m = MARK.exec(line);
    if (m) {
      if (items.length === 0) ordered = m[3] !== undefined;
      items.push(line.slice(m[0].length).trim());
    } else if (items.length === 0) {
      lead.push(line);
    } else if (!blank(line)) {
      // A wrapped bullet: a continuation dropped on the floor is a loss nobody sees.
      items[items.length - 1] += ` ${line.trim()}`;
    }
  }
  if (items.length === 0) return { kind: "prose", blocks };

  const rows = items.map((it) => {
    // An ordered step may label its halves (`1. *Immediate:* …`) or separate them like every
    // other section (`1. claim — source`).
    if (!ordered) return splitOnce(it);
    const m = STEP_LABEL.exec(it);
    return m ? { left: clean(m[1]!), right: m[2]!.trim() } : splitOnce(it);
  });
  const columns = (Object.hasOwn(COLUMNS, key) ? COLUMNS[key] : undefined) ?? (ordered ? (["Step", "Action"] as [string, string]) : null);
  const leadText = trimBlank(lead).join("\n");
  // A column empty on EVERY row means the split found nothing real: a list beats a dead column.
  const live = (side: (r: RcaRow) => string): boolean => rows.some((r) => side(r) !== "");
  if (columns && live((r) => r.left) && live((r) => r.right)) return { kind: "rows", lead: leadText, columns, rows };
  return { kind: "list", lead: leadText, items };
}

/**
 * Parses one RCA. Null when the text does not look like the template (fewer than two section
 * headings): a single whole-line bold run is a sentence a model emphasised, not a heading.
 */
export function parseRca(raw: string): Rca | null {
  const text = String(raw ?? "").replace(/\r\n?/g, "\n");
  const fields: RcaField[] = [];
  const bufs: { title: string; lines: string[] }[] = [{ title: "", lines: [] }];
  let fenced = false;

  for (const line of text.split("\n")) {
    if (FENCE.test(line)) {
      if (fenced || !oneLineFence(line)) fenced = !fenced;
      bufs[bufs.length - 1]!.lines.push(line);
      continue;
    }
    if (!fenced) {
      const t = line.trim();
      const f = FIELD.exec(t);
      if (f) {
        // `*[🟡 Severity:* \`Medium\`]*`: the model wrapped the whole LINE in brackets. Conditioned
        // on the label opening a bracket, so a value that legitimately ends in `]` keeps it.
        const bracketed = f[1]!.includes("[");
        fields.push({ label: clean(f[1]!), value: (bracketed ? f[2]!.replace(/\]\**$/, "") : f[2]!).trim() });
        continue;
      }
      // Before HEADING, because `*🟡 Severity: Medium*` IS a whole-line bold span. A bare
      // `*📈 Confidence*` captures nothing in group 2 and falls through to HEADING.
      const v = VERDICT_FIELD.exec(t);
      if (v && v[2]) {
        fields.push({ label: v[1]!, value: v[2].trim() });
        continue;
      }
      const h = HEADING.exec(t);
      if (h) {
        bufs.push({ title: clean(h[1]!), lines: [] });
        continue;
      }
    }
    bufs[bufs.length - 1]!.lines.push(line);
  }

  const sections = bufs
    .map((b) => ({ title: b.title, body: classify(b.title.toLowerCase(), b.lines) }))
    // An untitled empty preamble is noise; a titled section with nothing under it keeps its title.
    .filter((s) => s.title || !(s.body.kind === "prose" && s.body.blocks.length === 0));
  // The threshold counts sections that have a body, as it always did.
  const withBody = (s: RcaSection) => s.title && !(s.body.kind === "prose" && s.body.blocks.length === 0);
  if (sections.filter(withBody).length < 2) return null;
  return { fields, sections };
}
