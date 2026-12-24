import type { components } from "../../api/schema";
import { fmtInt } from "../../lib/format";
import { Panel } from "../../ui/blocks";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../ui/old/table";
import { Cost } from "../../ui/cost";
import { pricedTotal } from "../overview/Models";

export function Usage({ lines }: { lines: components["schemas"]["TokenLine"][] }) {
  const total = pricedTotal(lines);
  return (
    <Panel title="LLM usage" id="usage" trailing={total && <span className="meta">{total}</span>}>
      <Table phone="pairs">
        <TableHeader><TableRow>{["Backend", "Model", "Calls", "Input", "Output", "Cost"].map((h) => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader>
        <TableBody>
          {lines.map((l, i) => {
            const silent = l.input + l.output === 0;
            return (
              <TableRow key={i}>
                <TableCell label="Backend" className="primary" translate="no">{l.backend}</TableCell>
                <TableCell label="Model" className="mono" translate="no">{l.model}</TableCell>
                <TableCell label="Calls" className="num">{fmtInt(l.calls)}</TableCell>
                <TableCell label="Input" className="num">{silent ? <span className="meta">not reported</span> : fmtInt(l.input)}</TableCell>
                <TableCell label="Output" className="num">{silent ? "—" : fmtInt(l.output)}</TableCell>
                <TableCell label="Cost" className="num"><Cost line={l} /></TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </Panel>
  );
}
