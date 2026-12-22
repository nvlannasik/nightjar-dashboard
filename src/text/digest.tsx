import { Fragment } from "react";
import type { ReactNode } from "react";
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
const sep = (s: string): ReactNode =>
  s.split(" · ").map((p, i) => <Fragment key={i}>{i > 0 && <> <span className="digest-sep">·</span> </>}{p}</Fragment>);

/** One digest line as inline nodes: `*bold*`, `_italic_`, `code` and the ` · ` separators. */
export const digestInline = (s: string): ReactNode =>
  s.split(/(`[^`]+`)/).map((part, i) =>
    i % 2 === 1 ? <code key={i} translate="no">{part.slice(1, -1)}</code> : <Fragment key={i}>{weave(part, DIGEST, sep)}</Fragment>,
  );

function Block({ block }: { block: DigestBlock }) {
  if (block.kind === "text") return <p className="digest-text">{digestInline(block.text)}</p>;
  return (
    <ul className="digest-list">
      {block.items.map((it, i) => (
        <li key={i} data-tone={it.warning ? "warning" : undefined}>
          <p className="digest-line">{digestInline(it.text)}</p>
          {it.subs.map((s, k) => <p key={k} className="digest-sub">↳ {digestInline(s)}</p>)}
        </li>
      ))}
    </ul>
  );
}

/** The sections of one digest (the page's card head carries the day and the summary). */
export function DigestBody({ digest }: { digest: Digest }) {
  return (
    <div className="digest">
      {digest.sections.map((s, i) => {
        const blocks = s.blocks.map((b, k) => <Block key={k} block={b} />);
        if (!s.title) return <Fragment key={i}>{blocks}</Fragment>;
        return (
          <section key={i} className="digest-sec">
            <h3 className="digest-head">
              <span>{digestInline(s.title)}</span>
              {s.note !== null && <> <span className="digest-note">{digestInline(s.note)}</span></>}
            </h3>
            {blocks}
          </section>
        );
      })}
    </div>
  );
}
