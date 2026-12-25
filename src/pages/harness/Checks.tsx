import { Link } from "react-router";
import { fmtInt } from "../../lib/format";
import { Bar } from "../../ui/figures";
import { Section } from "../../ui/page";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHead } from "../../ui/table";
import type { Check } from "./gates";

/** Where one check's page is; the name is encoded, whatever it holds. */
export const checkPath = (name: string): string => `/harness/${encodeURIComponent(name)}`;

/** The checks, busiest first: what each does, how often it stepped in this week and over 30 days, and what became of it. */
export function Checks({ checks }: { checks: Check[] }) {
  const most = Math.max(1, ...checks.map((c) => c.d30));
  return (
    <Section title="Checks" note="stepping in: the times a check changed what the model did, not the times it only looked">
      <Table label="Checks" fixed widths={["22%", "29%", "10%", "17%", "22%"]}>
        <TableHeader><TableRow>
          <TableHead>Check</TableHead><TableHead>What it does</TableHead><TableHead num>This week</TableHead><TableHead>30 days</TableHead><TableHead>And then, over 30 days</TableHead>
        </TableRow></TableHeader>
        <TableBody>
          {checks.map((c) => (
            <TableRow key={c.name}>
              <TableRowHead>
                <Link to={checkPath(c.name)} className="nj-titlelink" translate={c.does === null ? "no" : undefined}>{c.title}</Link>
                {c.does !== null && <small className="nj-mono nj-muted" translate="no">{c.name}</small>}
              </TableRowHead>
              <TableCell label="What it does">{c.does === null ? <span className="nj-muted">This page has no words for this check</span> : <span className="nj-dim">{c.does}</span>}</TableCell>
              <TableCell label="This week" num>{fmtInt(c.d7)}</TableCell>
              <TableCell label="30 days">{c.d30 === 0 ? <span className="nj-num">0</span> : <span className="nj-cellbar"><Bar of={most * 1.4} value={c.d30} /></span>}</TableCell>
              <TableCell label="And then">{c.then.length === 0 ? <span className="nj-muted">nothing recorded</span> : <span className="nj-dim">{c.then.join(", ")}</span>}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Section>
  );
}
