import { Link } from "react-router";
import type { components } from "../../api/schema";
import { Breakable, Panel } from "../../ui/blocks";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../ui/old/table";
import { When } from "../../ui/time";
import { StateBadge } from "../../ui/tone";

// Other alert groups correlated into this incident's thread. One level: a child carries its own
// "Merged into" link instead.
export function Related({ rows, now }: { rows: components["schemas"]["ChildIncident"][]; now: Date }) {
  return (
    <Panel title="Related alerts" id="related">
      <Table phone="stack">
        <TableHeader><TableRow>{["Alertname", "Subjects", "Started", "Status"].map((h) => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader>
        <TableBody>
          {rows.map((c) => (
            <TableRow key={c.id}>
              <TableCell label="Alertname" className="primary"><Link to={`/incidents/${c.id}`}><Breakable name={c.alertname} /></Link></TableCell>
              <TableCell label="Subjects" translate="no">{c.subjects.length ? c.subjects.join(", ") : "—"}</TableCell>
              <TableCell label="Started" className="when">{c.fired_at ? <When at={c.fired_at} now={now} /> : <><span className="meta">recorded</span> <When at={c.created_at} now={now} /></>}</TableCell>
              <TableCell label="Status"><StateBadge resolvedAt={c.resolved_at} /></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Panel>
  );
}
