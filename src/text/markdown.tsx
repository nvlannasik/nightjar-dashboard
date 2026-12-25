import { Fragment } from "react";
import type { ReactNode } from "react";
import { Code } from "../ui/code";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";
import { weave, type Rule } from "./mrkdwn";

// Ported from the TS dashboard's markdown.ts: a CommonMark SUBSET sized to what the agent's
// prompt and skills (and the postmortem draft) contain. Headings, one list nesting level, fences,
// pipe tables, `**bold**`, `_italic_`/`*italic*`, `code`. No links, no images, no HTML: a `[x](y)`
// is the characters it is. Hand-rolled for the same reason rca.ts is, and the safety rule is
// structural now: the result is elements with text children, never a string of HTML.

// A non-word boundary (or line edge) must sit outside each italic delimiter, or `TIMEOUT_MS` and
// `snake_case` would grow an <em> around their own inner underscore. Bold runs first: `**x**` is
// two single-asterisk delimiters stacked.
const RULES: Rule[] = [
  [/()\*\*([^*]+)\*\*/g, "strong"],
  [/(^|[^\w*])\*([^*\s][^*]*?)\*(?!\*)(?=[^\w*]|$)/gm, "em"],
  [/(^|[^\w_])_([^_\s][^_]*?)_(?!_)(?=[^\w_]|$)/gm, "em"],
];

// Code spans are set aside FIRST and never see emphasis (a span is a tool name or a query, verbatim), but emphasis may begin, end and
// contain one: each span stands in the text as two private-use characters (a model's own are replaced) and comes back as <code>.
const SPAN = /\uE000[\uE100-\uF8FF]/;
const inline = (text: string): ReactNode => {
  const spans: string[] = [];
  const safe = text.replace(/[\uE000-\uF8FF]/g, "\uFFFD").replace(/`[^`]+`/g, (m) => {
    if (spans.length >= 0x1700) return m;
    spans.push(m.slice(1, -1));
    return "\uE000" + String.fromCharCode(0xe100 + spans.length - 1);
  });
  return weave(safe, RULES, (t) => t.split(new RegExp(`(${SPAN.source})`)).map((part, i) =>
    i % 2 === 1 ? <code key={i} translate="no">{spans[part.charCodeAt(1) - 0xe100]}</code> : part));
};

type Item = { text: string; subs: List[] };
type List = { tag: "ul" | "ol"; start: number; items: Item[] };

function ListView({ list }: { list: List }) {
  const Tag = list.tag;
  return (
    <Tag start={Tag === "ol" && list.start !== 1 ? list.start : undefined}>
      {list.items.map((it, i) => <li key={i}>{inline(it.text)}{it.subs.map((l, k) => <ListView key={k} list={l} />)}</li>)}
    </Tag>
  );
}

// The info string after an opening fence is anything without a backtick (`c++`, `yaml title`).
const FENCE_OPEN = /^```[^`]*$/;

/** One `- ` / `1. ` item, or null. `indent` is how deep, counted in leading spaces. */
function listItem(line: string): { ordered: boolean; indent: number; text: string; n: number } | null {
  const m = /^(\s*)(?:([-*])|(\d+)\.)\s+([^\n]*)$/.exec(line);
  if (!m) return null;
  return { ordered: !m[2], indent: m[1]!.length, text: m[4]!, n: Number(m[3] ?? 1) };
}

// Pipe tables, added for the postmortem draft's `## Timeline` and kept minimal: header row,
// separator row, body rows; no alignment, no column-count enforcement. `|` splits only when
// unescaped: the draft writes `\|` for a literal pipe inside a cell.
const startsBlock = (line: string): boolean => FENCE_OPEN.test(line) || /^#{1,6}\s/.test(line);

function splitTableRow(line: string): string[] {
  const parts = line.trim().split(/(?<!\\)\|/);
  // Only the OUTER delimiters leave empty strings: drop those two, not every empty cell.
  if (parts.length > 0 && parts[0]!.trim() === "") parts.shift();
  if (parts.length > 0 && parts[parts.length - 1]!.trim() === "") parts.pop();
  return parts.map((c) => c.trim());
}

// Recognised only when the NEXT line is a separator row: a bare "|" in prose is not a table.
function isTableSeparatorRow(line: string): boolean {
  if (!line.includes("|")) return false;
  const cells = splitTableRow(line);
  return cells.length > 0 && cells.every((c) => /^:?-+:?$/.test(c));
}

function slugger(): (text: string) => string {
  const seen = new Map<string, number>();
  return (text) => {
    const base = "md-" + (text.replace(/[`*_]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "section");
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base}-${n}`;
  };
}

/** The text of the draft's title with its markup taken off, and the source without that line: only when the first line with text is a `# heading` with words; else null. */
export function takeTitle(src: string): { title: string; rest: string } | null {
  const lines = src.split("\n");
  const i = lines.findIndex((l) => l.trim() !== "");
  const title = i < 0 ? undefined : /^#\s+(\S[^\n]*)$/.exec(lines[i]!)?.[1]!.replace(/[`*]/g, "").trim();
  return title ? { title, rest: lines.filter((_, k) => k !== i).join("\n") } : null;
}

/**
 * The document's headings in order, with the ids <Markdown> gives them (same fence rule: a `#`
 * inside a fence is a PromQL comment; same slugger), so a link to one always lands on it. `level`
 * is the source's (`##` is 2).
 */
export function outlineOf(src: string): Array<{ level: number; text: string; id: string }> {
  const slug = slugger();
  const out: Array<{ level: number; text: string; id: string }> = [];
  let fenced = false;
  for (const line of src.split("\n")) {
    if (fenced) { if (/^```\s*$/.test(line)) fenced = false; continue; }
    if (FENCE_OPEN.test(line)) { fenced = true; continue; }
    const h = /^(#{1,6})\s+([^\n]*)$/.exec(line);
    if (h) out.push({ level: h[1]!.length, text: h[2]!.replace(/[`*]/g, ""), id: slug(h[2]!) });
  }
  return out;
}

/** The entries of a document's "On this page": its shallowest headings, as the pane lists them. */
export function tocOf(src: string): { id: string; title: string }[] {
  const outline = outlineOf(src);
  const top = Math.min(...outline.map((h) => h.level));
  return outline.filter((h) => h.level === top).map((h) => ({ id: h.id, title: h.text }));
}

/**
 * Headings start at `<h2>`: the page owns `<h1>` (the draft's own title is lifted out of the text, see
 * `takeTitle`), so the document's SHALLOWEST heading lands on h2 whatever its depth in the source.
 */
export function Markdown({ source }: { source: string }) {
  const slug = slugger();
  const out: ReactNode[] = [];
  const lines = source.split("\n");
  const top = Math.min(6, ...outlineOf(source).map((h) => h.level));
  let list: List | null = null;
  let base = 0;
  let i = 0;
  const push = (n: ReactNode): void => { out.push(<Fragment key={out.length}>{n}</Fragment>); };
  const closeList = (): void => {
    if (list) push(<ListView list={list} />);
    list = null;
  };

  while (i < lines.length) {
    const line = lines[i]!;

    // Verbatim, with NO inline markup: these hold LogQL and PromQL an operator retypes.
    if (FENCE_OPEN.test(line)) {
      closeList();
      // Text typed after the fence (`kubectl get pods -n shop`) is kept as the first line; one word
      // (`js`, `c++`) is an info string.
      const info = line.slice(3).trim();
      const body: string[] = /\s/.test(info) ? [info] : [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i]!)) body.push(lines[i++]!);
      i++; // the closing fence, or the end of input if it was never closed
      push(<Code text={body.join("\n")} />);
      continue;
    }
    if (!line.trim()) {
      // A list goes on over a blank line when what follows is another item of its own level or a line indented under an item.
      let k = i + 1;
      while (k < lines.length && !lines[k]!.trim()) k++;
      const next = k < lines.length ? lines[k]! : "";
      const nextItem = listItem(next);
      const goes = list !== null && (nextItem ? nextItem.ordered === (list.tag === "ol") && nextItem.indent <= base : /^\s+\S/.test(next) && !startsBlock(next));
      if (!goes) closeList();
      i = k; // the rest of the run has the same answer: do not look over it again
      continue;
    }

    const heading = /^(#{1,6})\s+([^\n]*)$/.exec(line);
    if (heading) {
      closeList();
      const H = `h${Math.min(heading[1]!.length - top + 2, 6)}` as "h2";
      push(<H id={slug(heading[2]!)}>{inline(heading[2]!)}</H>);
      i++;
      continue;
    }

    if (line.includes("|") && i + 1 < lines.length && isTableSeparatorRow(lines[i + 1]!)) {
      closeList();
      const raw = (c: string): string => c.replace(/\\\|/g, "|");
      const cell = (c: string): ReactNode => inline(raw(c));
      const caption = (c: string | undefined): string | undefined => c && raw(c).replace(/[`*]/g, "");
      const head = splitTableRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i]!.trim().length > 0 && lines[i]!.includes("|")) rows.push(splitTableRow(lines[i++]!));
      push(
        <Table label={head.map(caption).join(", ")}>
          <TableHeader><TableRow>{head.map((c, k) => <TableHead key={k}>{cell(c)}</TableHead>)}</TableRow></TableHeader>
          <TableBody>
            {rows.map((r, k) => (
              <TableRow key={k}>{r.map((c, j) => <TableCell key={j} label={caption(head[j]) ?? ""}>{cell(c)}</TableCell>)}</TableRow>
            ))}
          </TableBody>
        </Table>,
      );
      continue;
    }

    const item = listItem(line);
    if (item) {
      // One nesting level is all the prompts use; deeper indents flatten into it.
      const tag = item.ordered ? "ol" : "ul";
      // `base` is the shallowest indent in this list: an item at or above it is a top-level item,
      // so a list indented from its first item stays one list. Deeper ones nest under the last.
      const nested = list !== null && item.indent > base;
      if (list && !nested) base = Math.min(base, item.indent);
      if (!nested) {
        if (list && list.tag !== tag) closeList();
        if (!list) base = item.indent;
        list ??= { tag, start: item.n, items: [] };
        list.items.push({ text: item.text, subs: [] });
      } else {
        const parent = list!.items[list!.items.length - 1]!;
        let sub = parent.subs[parent.subs.length - 1];
        if (sub?.tag !== tag) parent.subs.push((sub = { tag, start: item.n, items: [] }));
        sub.items.push({ text: item.text, subs: [] });
      }
      i++;
      continue;
    }

    // A line that goes on after an item, and starts no block, belongs to the item (the deepest one last written).
    if (list) {
      let at: Item = list.items[list.items.length - 1]!;
      for (let sub = at.subs[at.subs.length - 1]; sub; sub = at.subs[at.subs.length - 1]) at = sub.items[sub.items.length - 1]!;
      at.text += "\n" + line.trim();
      i++;
      continue;
    }
    // A paragraph runs until a blank line or anything that starts a block. Its first line is taken
    // unconditionally: TS's loop took none for a line like "```a``` x" (it ends a paragraph and is
    // no fence, since an info string has no backtick) and never advanced, which here would freeze
    // the tab. The only deviation from the TS grammar.
    const para: string[] = [lines[i++]!];
    while (i < lines.length && lines[i]!.trim() && !listItem(lines[i]!) && !/^(#{1,6}\s|```)/.test(lines[i]!)) para.push(lines[i++]!);
    push(<p>{inline(para.join("\n"))}</p>);
  }
  closeList();
  return <div className="nj-doc">{out}</div>;
}
