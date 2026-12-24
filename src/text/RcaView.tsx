import type { ReactNode } from "react";
import { firstSentence } from "../lib/titles";
import { Code } from "../ui/code";
import { Chain } from "../ui/events";
import { Kv } from "../ui/rows";
import { cx } from "../lib/cx";
import { inlineMrkdwn } from "./mrkdwn";
import { HEADINGS, splitReport } from "./preface";
import { parseRca, type RcaBody, type RcaField, type RcaRow } from "./rca";

/** One section of an analysis, ready to stand in a page: `late` ones come after "What happened". */
export type Part = { id: string; title: string; count?: string; late: boolean; node: ReactNode };

const LATE = new Set(["evidence", "ruled out"]);
// The ids the page itself uses, so that a section a model titled "Changes" cannot take one over.
const TAKEN = new Set(["note", "before", "rca", "changes", "related", "remediation", "feedback", "usage", "harness", "happened", "details", "rating"]);

// A model separates paragraphs with a blank line; the newlines INSIDE one are its own (the stylesheet keeps them).
const Paragraphs = ({ text }: { text: string }) =>
  text.split(/\n[ \t]*\n+/).map((p) => p.trim()).filter((p) => p !== "").map((p, i) => <p key={i}>{inlineMrkdwn(p)}</p>);

// `model`: what a model wrote keeps its own spaces and line breaks.
const Doc = ({ compact = false, model = false, children }: { compact?: boolean; model?: boolean; children: ReactNode }) =>
  <div className={cx("nj-doc", compact && "nj-doc--compact", model && "nj-doc--model")}>{children}</div>;

// "claim — _tool_ `target`": the source is the last part of a step, and starts with an underscore.
// (?<!\s) keeps a long run of spaces from being tried at every position.
const SOURCE = /(?<!\s)\s+[—–]\s+(?=_)/;
const LONG_STEP = 160;
const STEP = /^\s*\d+[.)]\s+(.*)$/;
// Only these two labels are dropped: the chain says them. "Hypothesis:", "Unconfirmed:", "Because (hypothesis):" stay, they are what the claim is.
const DROPPED = /^(?:\*(?:symptom|because):\*|(?:symptom|because):)\s*/i;
const MARK = /^\s*(?:\p{Extended_Pictographic}|:[a-z0-9_+-]+:)/u;
const SECTION_HEADING = /^\*([^*\n]+)\*$/;
const FENCE = /^\s*```/;

/** The raw lines of the section whose title (without its emoji, lower-cased) is `key`: the parsed body keeps neither its lead nor its labels. */
function rawSection(text: string, key: string): string[] | null {
  let out: string[] | null = null;
  let fenced = false;
  for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
    if (FENCE.test(line)) fenced = !fenced;
    const h = fenced ? null : SECTION_HEADING.exec(line.trim());
    if (h && out) return out;
    if (h) { if (h[1]!.replace(/^[^\p{L}\p{N}]+/u, "").trim().toLowerCase() === key) out = []; continue; }
    out?.push(line);
  }
  return out;
}

const capital = (s: string) => s.replace(/^\p{Ll}/u, (c) => c.toUpperCase());

/**
 * The cause as the model wrote it: the sentence before its steps, a chain of the steps (each a claim, with where it was read
 * under it), and what stands after them (the template's last line, "⛔ Not visible from here"). Null when there are no
 * numbered steps. Only "Symptom:" and "Because:" are dropped from a step; its claim begins with a capital.
 */
function causeNode(lines: string[]): ReactNode {
  const lead: string[] = [];
  const steps: string[] = [];
  const tail: string[] = [];
  // Blank lines after a step wait here: the next line with text decides whether they end the steps.
  let gap: string[] = [];
  for (const line of lines) {
    const m = STEP.exec(line);
    if (tail.length > 0) tail.push(line);
    else if (steps.length === 0) { if (m) steps.push(m[1]!.trim()); else lead.push(line); }
    else if (line.trim() === "") gap.push(line);
    else if (m) { steps.push(m[1]!.trim()); gap = []; }
    // a pictograph or an emoji code ends the steps; so does any text after a blank line; any other line wraps the step
    else if (gap.length > 0 || MARK.test(line)) { for (const g of gap) tail.push(g); tail.push(line); }
    else steps[steps.length - 1] += ` ${line.trim()}`;
  }
  if (steps.length === 0) return null;
  const items = steps.map((t) => {
    const text = t.replace(DROPPED, "");
    const m = SOURCE.exec(text);
    const claim = capital(m ? text.slice(0, m.index) : text);
    return { title: inlineMrkdwn(claim), note: m ? inlineMrkdwn(text.slice(m.index + m[0].length)) : undefined, long: claim.length > LONG_STEP };
  });
  const words = (l: string[]) => l.join("\n").trim() !== "" && <Doc model><Paragraphs text={l.join("\n")} /></Doc>;
  return <>{words(lead)}<Chain items={items} />{words(tail)}</>;
}

function rowsNode(label: boolean, lead: string, rows: RcaRow[]): ReactNode {
  // A label ("Immediate") keeps its colon; a claim and its reason keep a dash.
  const items = rows.map((r, i) => (
    <li key={i}>
      {label ? <><b>{inlineMrkdwn(r.left)}:</b> {inlineMrkdwn(r.right)}</> : <>{inlineMrkdwn(r.left)}{r.right && <> <span className="nj-muted">— {inlineMrkdwn(r.right)}</span></>}</>}
    </li>
  ));
  return <Doc model compact={!label}>{lead && <Paragraphs text={lead} />}{label ? <ol>{items}</ol> : <ul>{items}</ul>}</Doc>;
}

function bodyNode(key: string, body: RcaBody, raw: string[] | null): ReactNode {
  const cause = key === "root cause" && raw ? causeNode(raw) : null;
  if (cause) return cause;
  if (body.kind === "rows") return rowsNode(key !== "root cause" && (body.columns[0] === "Horizon" || body.columns[0] === "Step"), body.lead, body.rows);
  const compact = LATE.has(key);
  if (body.kind === "list") {
    return <Doc model compact={compact}>{body.lead && <Paragraphs text={body.lead} />}<ul>{body.items.map((it, i) => <li key={i}>{inlineMrkdwn(it)}</li>)}</ul></Doc>;
  }
  return <Doc model compact={compact}>{body.blocks.map((b, i) => (b.code ? <Code key={i} text={b.text} /> : <Paragraphs key={i} text={b.text} />))}</Doc>;
}

/** What a section says, as text: for its first sentence and for counting its steps. */
function textOf(body: RcaBody): string {
  if (body.kind === "prose") return body.blocks.filter((b) => !b.code).map((b) => b.text).join("\n\n");
  if (body.kind === "list") return [body.lead, ...body.items].filter(Boolean).join("\n");
  return [body.lead, ...body.rows.map((r) => `${r.left} ${r.right}`)].filter(Boolean).join("\n");
}

function countOf(body: RcaBody): string | undefined {
  if (body.kind === "list") return String(body.items.length);
  if (body.kind === "rows") return String(body.rows.length);
  const steps = body.blocks.filter((b) => !b.code).reduce((n, b) => n + (b.text.match(/^\s*\d+[.)]\s/gm)?.length ?? 0), 0);
  return steps > 0 ? `${steps} ${steps === 1 ? "step" : "steps"}` : undefined;
}

// 240 characters are shown: what is read for them need not be 200 KB (the markup rules of firstSentence are not linear in a hostile line).
const ledeOf = (text: string) => firstSentence(text.slice(0, 2000), 240);

const slug = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "section";

/**
 * The analysis as the sections the model wrote, in its order, each under its page heading; "Evidence" and "Ruled out" are
 * `late`. `lede` is the first sentence of its TL;DR (of its first section without one). A text that does not follow the
 * template is one section of plain paragraphs. `rca` is the id `#rca` lands on: the cause when there is one.
 */
export function analysisOf(raw: string): { parts: Part[]; lede: string } {
  const r = splitReport(raw);
  const text = r.report;
  const parsed = parseRca(text);
  if (!parsed) return { parts: [{ id: "rca", title: "The analysis", late: false, node: <Doc model>{r.all.split(/\n[ \t]*\n+/).map((p) => p.trim()).filter(Boolean).map((p, i) => <p key={i}>{p}</p>)}</Doc> }], lede: ledeOf(r.all) };

  const ids = new Set(TAKEN);
  const parts: Part[] = parsed.sections.map((s) => {
    const key = s.title.toLowerCase();
    const heading = HEADINGS.get(key);
    // A heading in brackets is shown without them; one that opens none keeps its closing bracket out too.
    const shown = s.title.replace(/^\[(.*)\]$/, "$1").replace(/^([^[]*)\]$/, "$1");
    let id = slug(heading ?? shown);
    while (ids.has(id)) id += "-2";
    ids.add(id);
    return { id, title: heading ?? (shown || "Analysis"), count: countOf(s.body), late: LATE.has(key), node: bodyNode(key, s.body, key === "root cause" ? rawSection(text, key) : null) };
  });
  // The verdicts a model closes with (Severity, Confidence) and the fields it wrote first: a line each, as it wrote them.
  const rated: RcaField[] = [...r.rated, ...parsed.fields];
  const keep = parsed.sections.flatMap((s, i) => (["severity", "confidence"].includes(s.title.toLowerCase()) && s.body.kind === "prose" && s.body.blocks.length === 1 && !s.body.blocks[0]!.code && !s.body.blocks[0]!.text.includes("\n") ? [i] : []));
  keep.forEach((i) => rated.push({ label: parsed.sections[i]!.title, value: textOf(parsed.sections[i]!.body) }));
  const shown = parts.filter((_, i) => !keep.includes(i));
  if (rated.length) shown.push({ id: "rating", title: "As the agent rated it", late: false, node: <Kv rows={rated.map((f) => [f.label, inlineMrkdwn(f.value)])} /> });

  const cause = shown.find((p) => p.title === "Why it happens") ?? shown[0];
  if (cause) cause.id = "rca";
  // What stood before the report: the agent's own note first, the talk last (after Ruled out).
  if (r.note) shown.unshift({ id: "note", title: "A note from the agent", late: false, node: <Doc model><Paragraphs text={r.note} /></Doc> });
  if (r.before) shown.push({ id: "before", title: "Before the report", late: true, node: <Doc model><Paragraphs text={r.before} /></Doc> });
  const tldr = parsed.sections.find((s) => s.title.toLowerCase() === "tl;dr");
  const first = parsed.sections.find((s) => textOf(s.body) !== "");
  return { parts: shown, lede: ledeOf(textOf((tldr ?? first)?.body ?? { kind: "prose", blocks: [{ code: false, text }] })) };
}
