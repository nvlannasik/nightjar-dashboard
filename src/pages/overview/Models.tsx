import type { components } from "../../api/schema";
import { fmtInt, fmtUsd, unreported } from "../../lib/format";
import { Cost } from "../../ui/cost";
import { Section } from "../../ui/page";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHead } from "../../ui/table";

type Line = components["schemas"]["TokenLine"];

// Only the priced backends add up (an unpriced one is not $0), so the total says what it covers.
export function pricedTotal(lines: Line[]): string {
  const priced = lines.flatMap((l) => (l.cost_usd === null ? [] : [l.cost_usd]));
  return priced.length ? `${fmtUsd(priced.reduce((a, b) => a + b, 0))} on priced backends` : "";
}

const COLUMNS: [string, boolean][] = [["Backend", false], ["Model", false], ["Calls", true], ["Input", true], ["Output", true], ["Cache read", true], ["Cost", true]];

/** Per backend AND model: under the router, "which model did that" is the question. */
export function Models({ lines, id }: { lines: Line[]; id?: string }) {
  return (
    <Section title="What each model used" id={id} note={pricedTotal(lines) || undefined}>
      <Table label="Tokens by backend and model">
        <TableHeader>
          <TableRow>{COLUMNS.map(([h, num]) => <TableHead key={h} num={num}>{h}</TableHead>)}</TableRow>
        </TableHeader>
        <TableBody>
          {lines.map((l, i) => (
            <TableRow key={i}>
              <TableRowHead translate="no">{l.backend}</TableRowHead>
              <TableCell label="Model" translate="no">{l.model}</TableCell>
              <TableCell label="Calls" num>{fmtInt(l.calls)}</TableCell>
              {unreported(l)
                ? ["Input", "Output", "Cache read"].map((h) => <TableCell key={h} label={h} num><span className="nj-muted">not reported</span></TableCell>)
                : <>
                  <TableCell label="Input" num>{fmtInt(l.input)}</TableCell>
                  <TableCell label="Output" num>{fmtInt(l.output)}</TableCell>
                  <TableCell label="Cache read" num>{fmtInt(l.cache_read)}</TableCell>
                </>}
              <TableCell label="Cost" num><Cost line={l} /></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Section>
  );
}
