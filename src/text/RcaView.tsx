import type { ReactNode } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/old/table";
import { Dash } from "../ui/tone";
import { inlineMrkdwn } from "./mrkdwn";
import { parseRca, type RcaBody, type RcaField } from "./rca";

const Card = ({ children }: { children: ReactNode }) => <div className="prose">{children}</div>;

// A model separates paragraphs with a blank line; one <p> each gives the break a margin. The
// newlines INSIDE a paragraph are the model's own (pre-wrap keeps them). `fmt` is a parameter
// because the refused path wants the paragraphs and none of the markup.
const Paragraphs = ({ text, fmt }: { text: string; fmt: (s: string) => ReactNode }) =>
  text.split(/\n[ \t]*\n+/).map((p) => p.trim()).filter((p) => p !== "")
    .map((p, i) => <p key={i} className="prose-text">{fmt(p)}</p>);

// One span per line: on a phone the excerpt wraps, and a line that is its own block can hang its
// own indent, so a record's start is still marked.
const CodeBlock = ({ text }: { text: string }) => (
  <pre className="rca-code" translate="no">
    <code>{text.split("\n").map((l, i) => <span key={i}>{l}</span>)}</code>
  </pre>
);

function Body({ body }: { body: RcaBody }) {
  if (body.kind === "prose") {
    if (body.blocks.length === 0) return null;
    return (
      <Card>
        {body.blocks.map((b, i) => (b.code ? <CodeBlock key={i} text={b.text} /> : <Paragraphs key={i} text={b.text} fmt={inlineMrkdwn} />))}
      </Card>
    );
  }
  const lead = body.lead ? <Paragraphs text={body.lead} fmt={inlineMrkdwn} /> : null;
  if (body.kind === "list") {
    return <Card>{lead}<ul className="rca-list">{body.items.map((it, i) => <li key={i}>{inlineMrkdwn(it)}</li>)}</ul></Card>;
  }
  const [l, r] = body.columns;
  return (
    <>
      {lead && <Card>{lead}</Card>}
      <Table phone="stack">
        <TableHeader><TableRow><TableHead>{l}</TableHead><TableHead>{r}</TableHead></TableRow></TableHeader>
        <TableBody>
          {body.rows.map((row, i) => (
            <TableRow key={i}>
              <TableCell label={l} className="primary">{row.left ? inlineMrkdwn(row.left) : <Dash />}</TableCell>
              <TableCell label={r}>{inlineMrkdwn(row.right)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </>
  );
}

const Fields = ({ items, className }: { items: RcaField[]; className: string }) =>
  items.length === 0 ? null : (
    <dl className={className}>
      {items.map((f, i) => <div key={i}><dt>{f.label}</dt><dd>{inlineMrkdwn(f.value)}</dd></div>)}
    </dl>
  );

// Severity and Confidence close the template as verdicts: a word, or a word and the one line that
// justifies it. As a strip they read as what they are, instead of a heading and a panel for eight
// characters. Matched by name; only a body that is genuinely one line is promoted.
const VERDICTS = new Set(["severity", "confidence"]);
function oneLine(body: RcaBody): string | null {
  if (body.kind !== "prose" || body.blocks.length !== 1) return null;
  const [b] = body.blocks;
  return !b!.code && !b!.text.includes("\n") ? b!.text : null;
}

/** The RCA section by section when it follows the template, and as plain paragraphs when not. */
export function Rca({ text }: { text: string }) {
  const parsed = parseRca(text);
  if (!parsed) return <Card><Paragraphs text={text} fmt={(s) => s} /></Card>;

  const verdicts: RcaField[] = [];
  const sections = parsed.sections.filter((s) => {
    const line = VERDICTS.has(s.title.toLowerCase()) ? oneLine(s.body) : null;
    if (line === null) return true;
    verdicts.push({ label: s.title, value: line });
    return false;
  });
  // The model's own fields lead (it wrote them as a preamble); the promoted verdicts trail,
  // because the evidence they rest on is above them. One <section> per section carries the rule
  // between two, since a body is sometimes one element and sometimes two (a lead AND a table).
  return (
    <div className="rca">
      <Fields items={parsed.fields} className="rca-fields" />
      {sections.map((s, i) => (
        <section key={i} className="rca-sec">
          {s.title && <h3 className="rca-head">{s.title}</h3>}
          <Body body={s.body} />
        </section>
      ))}
      <Fields items={verdicts} className="rca-fields verdicts" />
    </div>
  );
}
