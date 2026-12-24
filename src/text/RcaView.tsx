import type { ReactNode } from "react";
import { firstSentence } from "../lib/titles";
import { Code } from "../ui/code";
import { Chain } from "../ui/events";
import { Section } from "../ui/page";
import { Kv } from "../ui/rows";
import { inlineMrkdwn } from "./mrkdwn";
import { parseRca, type RcaBody, type RcaField, type RcaRow } from "./rca";

/** One section of an analysis, ready to stand in a page: `late` ones come after "What happened". */
export type Part = { id: string; title: string; count?: string; late: boolean; node: ReactNode };

// The headings of the template's sections, as the page says them (keys: the model's title, lower-cased).
const HEADINGS = new Map(Object.entries({
  "tl;dr": "In short", "impact if unresolved": "If nothing is done", "recommended actions": "What to do", runbook: "Runbook",
  "root cause": "Why it happens", evidence: "Evidence", "ruled out": "Ruled out",
}));
const LATE = new Set(["evidence", "ruled out"]);
// The ids the page itself uses, so that a section a model titled "Changes" cannot take one over.
const TAKEN = new Set(["rca", "changes", "related", "remediation", "feedback", "usage", "harness", "happened", "details", "rating"]);

// A model separates paragraphs with a blank line; the newlines INSIDE one are its own (the stylesheet keeps them).
const Paragraphs = ({ text }: { text: string }) =>
  text.split(/\n[ \t]*\n+/).map((p) => p.trim()).filter((p) => p !== "").map((p, i) => <p key={i}>{inlineMrkdwn(p)}</p>);

const Doc = ({ compact = false, children }: { compact?: boolean; children: ReactNode }) => <div className={compact ? "nj-doc nj-doc--compact" : "nj-doc"}>{children}</div>;

// "claim — _tool_ `target`": the source is the last part of a step, and starts with an underscore.
// (?<!\s) keeps a long run of spaces from being tried at every position.
const SOURCE = /(?<!\s)\s+[—–]\s+(?=_)/;
const PURE_SOURCE = /^_\S+_(?:\s+`[^`]*`)?$/;
const LONG_STEP = 160;

/**
 * A step of a cause. `1. *Symptom:* claim — _tool_ target` arrives as a label (Symptom) and the rest; `1. claim — _tool_ target`
 * as a claim and a source. The label goes: the chain says it. shortcut: a label is told from a claim by being one or two
 * short words with no punctuation and not followed by a bare source; a one-word claim with a plain-text source reads as a label.
 */
function step(r: RcaRow): { claim: string; source: string } {
  const label = r.right !== "" && r.left.length <= 24 && r.left.split(/\s+/).length <= 2 && !/[.,;:`_]/.test(r.left) && !PURE_SOURCE.test(r.right);
  const [claim, source] = label ? [r.right, ""] : [r.left, r.right];
  if (source !== "") return { claim, source };
  const m = SOURCE.exec(claim);
  return m ? { claim: claim.slice(0, m.index), source: claim.slice(m.index + m[0].length) } : { claim, source: "" };
}

function rowsNode(key: string, columns: [string, string], lead: string, rows: RcaRow[]): ReactNode {
  if (key === "root cause") {
    return <Chain items={rows.map((r) => { const s = step(r); return { title: inlineMrkdwn(s.claim), note: s.source ? inlineMrkdwn(s.source) : undefined, long: s.claim.length > LONG_STEP }; })} />;
  }
  // The first half is a label ("Immediate") for the sections that number their steps; elsewhere it is the claim itself.
  const label = columns[0] === "Horizon" || columns[0] === "Step";
  const items = rows.map((r, i) => (
    <li key={i}>
      {label ? <><b>{inlineMrkdwn(r.left)}</b> {inlineMrkdwn(r.right)}</> : <>{inlineMrkdwn(r.left)}{r.right && <> <span className="nj-muted">{inlineMrkdwn(r.right)}</span></>}</>}
    </li>
  ));
  return <Doc compact={!label}>{lead && <Paragraphs text={lead} />}{label ? <ol>{items}</ol> : <ul>{items}</ul>}</Doc>;
}

function bodyNode(key: string, body: RcaBody): ReactNode {
  if (body.kind === "rows") return rowsNode(key, body.columns, body.lead, body.rows);
  const compact = LATE.has(key);
  if (body.kind === "list") {
    return <Doc compact={compact}>{body.lead && <Paragraphs text={body.lead} />}<ul>{body.items.map((it, i) => <li key={i}>{inlineMrkdwn(it)}</li>)}</ul></Doc>;
  }
  return <Doc compact={compact}>{body.blocks.map((b, i) => (b.code ? <Code key={i} text={b.text} /> : <Paragraphs key={i} text={b.text} />))}</Doc>;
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
export function analysisOf(text: string): { parts: Part[]; lede: string } {
  const parsed = parseRca(text);
  if (!parsed) return { parts: [{ id: "rca", title: "The analysis", late: false, node: <Doc>{text.split(/\n[ \t]*\n+/).map((p) => p.trim()).filter(Boolean).map((p, i) => <p key={i}>{p}</p>)}</Doc> }], lede: ledeOf(text) };

  const ids = new Set(TAKEN);
  const parts: Part[] = parsed.sections.map((s) => {
    const key = s.title.toLowerCase();
    const heading = HEADINGS.get(key);
    let id = slug(heading ?? s.title);
    while (ids.has(id)) id += "-2";
    ids.add(id);
    return { id, title: heading ?? (s.title || "Analysis"), count: countOf(s.body), late: LATE.has(key), node: bodyNode(key, s.body) };
  });
  // The verdicts a model closes with (Severity, Confidence) and the fields it wrote first: a line each, as it wrote them.
  const rated: RcaField[] = [...parsed.fields];
  const keep = parsed.sections.flatMap((s, i) => (["severity", "confidence"].includes(s.title.toLowerCase()) && s.body.kind === "prose" && s.body.blocks.length === 1 && !s.body.blocks[0]!.code && !s.body.blocks[0]!.text.includes("\n") ? [i] : []));
  keep.forEach((i) => rated.push({ label: parsed.sections[i]!.title, value: textOf(parsed.sections[i]!.body) }));
  const shown = parts.filter((_, i) => !keep.includes(i));
  if (rated.length) shown.push({ id: "rating", title: "As the agent rated it", late: false, node: <Kv rows={rated.map((f) => [f.label, inlineMrkdwn(f.value)])} /> });

  const cause = shown.find((p) => p.title === "Why it happens") ?? shown[0];
  if (cause) cause.id = "rca";
  const tldr = parsed.sections.find((s) => s.title.toLowerCase() === "tl;dr");
  const first = parsed.sections.find((s) => textOf(s.body) !== "");
  return { parts: shown, lede: ledeOf(textOf((tldr ?? first)?.body ?? { kind: "prose", blocks: [{ code: false, text }] })) };
}

/** The whole analysis, section after section (the incident page places the parts itself). */
export function Rca({ text }: { text: string }) {
  const { parts } = analysisOf(text);
  return <>{[...parts.filter((p) => !p.late), ...parts.filter((p) => p.late)].map((p) => <Section key={p.id} id={p.id} title={p.title}>{p.node}</Section>)}</>;
}
