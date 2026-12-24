import { Fragment } from "react";
import type { ReactNode } from "react";
import { Section } from "../ui/page";
import { Lines } from "../ui/rows";
import { weave, type Rule } from "./mrkdwn";

// Ported from the TS dashboard's digest-views.ts. The digest is Slack mrkdwn written by code, not
// a model, but it quotes alert names and pod names, so it gets the same treatment: structure out,
// elements in, nothing as a string of HTML. TS's `body` string is `sections` here.

export type DigestItem = { text: string; warning: boolean; subs: string[] };
export type DigestBlock = { kind: "text"; text: string } | { kind: "list"; items: DigestItem[] };
export type DigestSection = { title: string; note: string | null; blocks: DigestBlock[] };
export type Digest = { title: string | null; summary: string | null; sections: DigestSection[] };

// `*🖥️ Hosts* _(lowest available in 24 h · …)_`: a section heading and its note.
const SECTION = /^\*([^*\n]+)\*(?:\s+_\(([^\n]+)\)_)?$/;
const WARN = /^⚠️\s*/;

/** The digest split the way it reads: its title line, its one-line summary, then sections. */
export function parseDigest(text: string): Digest {
  // `<!date^<epoch>^<format>|<fallback>>` becomes its fallback.
  const lines = text.replace(/<!date\^\d+\^[^|<>]*\|([^>]*)>/g, "$1").split("\n");
  let i = 0;
  while (i < lines.length && !lines[i]!.trim()) i++;
  // The first whole-bold line is the title ("🩺 Daily health — <day>") when a plain line follows
  // it; that plain line is the summary.
  let title: string | null = null;
  let summary: string | null = null;
  const titleMatch = SECTION.exec(lines[i]?.trim() ?? "");
  if (titleMatch && !titleMatch[2]) {
    const next = lines[i + 1]?.trim() ?? "";
    if (next && !SECTION.test(next) && !next.startsWith("• ") && !next.startsWith("↳ ")) {
      title = titleMatch[1]!;
      summary = next;
      i += 2;
    }
  }

  const sections: DigestSection[] = [];
  let cur: DigestSection = { title: "", note: null, blocks: [] };
  let items: DigestItem[] = [];
  const flushItems = (): void => {
    if (items.length) cur.blocks.push({ kind: "list", items });
    items = [];
  };
  const closeSection = (): void => {
    flushItems();
    if (cur.title || cur.blocks.length) sections.push(cur);
  };
  for (; i < lines.length; i++) {
    const t = lines[i]!.trim();
    if (!t) continue;
    const head = SECTION.exec(t);
    if (head) {
      closeSection();
      cur = { title: head[1]!, note: head[2] ?? null, blocks: [] };
    } else if (t.startsWith("• ")) {
      const line = t.slice(2);
      items.push({ text: line, warning: WARN.test(line), subs: [] });
    } else if (t.startsWith("↳ ")) {
      if (!items.length) items.push({ text: "", warning: false, subs: [] });
      items[items.length - 1]!.subs.push(t.slice(2));
    } else {
      flushItems();
      cur.blocks.push({ kind: "text", text: t });
    }
  }
  closeSection();
  return { title, summary, sections };
}

const DIGEST: Rule[] = [
  [/(^|[\s(])\*([^*\n]+)\*(?=$|[\s).,:;])/g, "strong"],
  [/(^|[\s(])_([^_\n]+)_(?=$|[\s).,:;])/g, "em"],
];

/** One digest line as inline nodes: `*bold*`, `_italic_` and `code`. */
export const digestInline = (s: string): ReactNode =>
  s.split(/(`[^`]+`)/).map((part, i) =>
    i % 2 === 1 ? <code key={i} translate="no">{part.slice(1, -1)}</code> : <Fragment key={i}>{weave(part, DIGEST)}</Fragment>,
  );

/** One digest line as plain text, the markers of `digestInline` taken off (for a heading and a pick). */
export const digestPlain = (s: string): string =>
  s.replace(/`([^`]+)`/g, "$1").replace(/(^|[\s(])([*_])([^*_\n]+)\2(?=$|[\s).,:;])/g, "$1$3");

// The emoji a section's title starts with is the digest's own decoration: the page names a part by its words.
const bare = (title: string) => title.replace(/^[^\p{L}\p{N}]+/u, "");

function Block({ block }: { block: DigestBlock }) {
  if (block.kind === "text") return <p>{digestInline(block.text)}</p>;
  return (
    <Lines>
      {block.items.map((it, i) => (
        <div key={i} className="nj-line">
          <span className="nj-line__grow">
            <span>{digestInline(it.text)}</span>
            {it.subs.map((s, k) => <span key={k} className="nj-muted nj-small">↳ {digestInline(s)}</span>)}
          </span>
          {/* the mark stays in the text; the word is for a reader the mark does not reach */}
          {it.warning && <span className="nj-bad nj-medium">Warning</span>}
        </div>
      ))}
    </Lines>
  );
}

/** The sections of one digest, each a `Section` of the page (the title and the summary are the page's own). */
export function DigestBody({ digest }: { digest: Digest }) {
  return (
    <>
      {digest.sections.map((s, i) => {
        const blocks = s.blocks.map((b, k) => <Block key={k} block={b} />);
        if (!s.title) return <Fragment key={i}>{blocks}</Fragment>;
        return <Section key={i} title={digestInline(bare(s.title) || s.title)} note={s.note !== null ? digestInline(s.note) : undefined}>{blocks}</Section>;
      })}
    </>
  );
}
