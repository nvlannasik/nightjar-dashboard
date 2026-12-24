import type { ReactNode } from "react";
import { Link } from "react-router";
import type { components } from "../../api/schema";
import { incidentSummary } from "../../text/mrkdwn";
import { Breakable } from "../../ui/blocks";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../ui/old/table";
import { When } from "../../ui/time";
import { SeverityBadge, StateBadge, tone } from "../../ui/tone";

type Row = components["schemas"]["IncidentRow"];

// Every cell carries a class, including the two that hold only a badge: below 46rem the
// stylesheet lays each row out as a card and addresses the cells by NAME (tables.css), and a
// positional selector would re-target silently the day someone inserts a column.
/** `showCluster` is for a multi-cluster agent: a Cluster column after the alert. */
export function IncidentTable({ rows, now, showCluster = false, empty }: {
  rows: Row[]; now: Date; showCluster?: boolean;
  /** What stands in for the table when there are no rows. */
  empty: ReactNode;
}) {
  if (rows.length === 0) return <>{empty}</>;
  return (
    <Table phone="cards">
      <TableHeader>
        <TableRow>
          <TableHead>When</TableHead><TableHead>Alert</TableHead>
          {showCluster && <TableHead>Cluster</TableHead>}
          <TableHead>Namespace</TableHead><TableHead>Severity</TableHead><TableHead>State</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.id} data-tone={tone(r.severity) || undefined}>
            {/* "When" is created_at on purpose, not fired_at: the list, its order, its paging and its date
                filter are all about when the agent recorded the incident, and a column that showed
                another time would disagree with the order it sits in. The incident's own page says when it fired. */}
            <TableCell className="when" label="When"><When at={r.created_at} now={now} /></TableCell>
            <TableCell className="primary" label="Alert">
              <Link to={`/incidents/${r.id}`}><Breakable name={r.alertname} /></Link>
              {r.root_cause && <div className="sub summary">{incidentSummary(r.root_cause)}</div>}
            </TableCell>
            {showCluster && <TableCell className="cluster mono" label="Cluster" translate="no">{r.cluster ?? "—"}</TableCell>}
            <TableCell className="ns mono" label="Namespace" translate="no">{r.namespace ?? "—"}</TableCell>
            <TableCell className="sev" label="Severity"><SeverityBadge severity={r.severity} /></TableCell>
            <TableCell className="status" label="State"><StateBadge resolvedAt={r.resolved_at} /></TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
