import type { components } from "../../api/schema";
import { ShareBar } from "../../charts/ShareBar";
import { fmtCompact, fmtInt, fmtPct, fmtUsd } from "../../lib/format";
import { IconChip } from "../../app/icons";
import { CardHead, Empty, Panel } from "../../ui/blocks";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../ui/table";

type Tokens = components["schemas"]["TokenTotals"];
type Line = components["schemas"]["TokenLine"];

// Only the priced backends add up (an unpriced one is not $0), so the total says what it covers.
export function pricedTotal(lines: Line[]): string {
  const priced = lines.flatMap((l) => (l.cost_usd === null ? [] : [l.cost_usd]));
  return priced.length ? `${fmtUsd(priced.reduce((a, b) => a + b, 0))} on priced backends` : "";
}

/** What the investigating cost: the total, how it split, what the cache saved. */
export function TokenCard({ tokens: t }: { tokens: Tokens }) {
  return (
    <section className="card">
      <CardHead title="Token usage" />
      {t.calls === 0 ? (
        <Empty headline="No LLM calls recorded in this window." next="Accounting starts with the next investigation the agent runs." icon={<IconChip />} />
      ) : <TokenFigures t={t} />}
    </section>
  );
}

function TokenFigures({ t }: { t: Tokens }) {
  const total = t.input + t.output;
  const cost = pricedTotal(t.by_backend);
  return (
    <>
      {/* The headline is abbreviated for a third of a row; the exact count is the line under it. */}
      <p className="figure"><b>{fmtCompact(total)}</b><span>{fmtInt(total)} tokens over {fmtInt(t.calls)} calls</span></p>
      {/* The split says what the problem is: 95% input is a caching problem, 40% output a verbosity one. */}
      <ShareBar label="tokens by direction" slices={[
        { label: "Input", value: t.input, tone: "", lead: true, display: `${fmtCompact(t.input)} · ${fmtPct(t.input, total)}` },
        { label: "Output", value: t.output, tone: "", display: `${fmtCompact(t.output)} · ${fmtPct(t.output, total)}` },
      ]} />
      <p className="meta">{fmtCompact(t.cache_read)} cache reads · {fmtCompact(t.cache_creation)} written{cost && ` · ${cost}`}</p>
    </>
  );
}

export function Cost({ line: l }: { line: Line }) {
  if (l.input + l.output === 0) return <span className="meta">not reported</span>;
  return l.cost_usd === null ? <span className="meta">not priced</span> : <>{fmtUsd(l.cost_usd)}</>;
}

// Per backend AND model: under the router, "which model did that" is the question. Seven columns
// is the widest table here, so it stacks as pairs and a backend's whole accounting is one block.
export function TokenTable({ lines }: { lines: Line[] }) {
  return (
    <Panel title="Token usage by backend">
      <Table phone="pairs">
        <TableHeader>
          <TableRow>
            {["Backend", "Model", "Calls", "Input", "Output", "Cache read", "Cost"].map((h) => <TableHead key={h}>{h}</TableHead>)}
          </TableRow>
        </TableHeader>
        <TableBody>
          {lines.map((l, i) => (
            <TableRow key={i}>
              <TableCell className="primary" label="Backend" translate="no">{l.backend}</TableCell>
              <TableCell className="mono" label="Model" translate="no">{l.model}</TableCell>
              <TableCell className="num" label="Calls">{fmtInt(l.calls)}</TableCell>
              <TableCell className="num" label="Input">{fmtInt(l.input)}</TableCell>
              <TableCell className="num" label="Output">{fmtInt(l.output)}</TableCell>
              <TableCell className="num" label="Cache read">{fmtInt(l.cache_read)}</TableCell>
              <TableCell className="num" label="Cost"><Cost line={l} /></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Panel>
  );
}
