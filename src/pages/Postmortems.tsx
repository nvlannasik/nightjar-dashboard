import { Link } from "react-router";
import { IconPostmortem } from "../app/icons";
import { usePostmortems } from "../api/queries";
import { fmtInt } from "../lib/format";
import { useNow } from "../lib/useNow";
import { Breakable, Empty, PageHead } from "../ui/blocks";
import { QueryView } from "../ui/query";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/old/table";
import { When } from "../ui/time";
import { SeverityBadge, tone } from "../ui/tone";
import { Who } from "../ui/who";

/** The API returns at most this many drafts (the newest); a list of exactly this many is cut. */
const POSTMORTEM_CUT = 100;

/** Every incident that has a draft, newest draft first. A draft is made in Slack, so the empty state says that, not "create". */
export function Postmortems() {
  const q = usePostmortems();
  const now = useNow();
  const n = q.data?.items.length;
  return (
    <>
      <title>Postmortems · Nightjar</title>
      <PageHead eyebrow="Monitor" title="Postmortems"
        lede={<>{n ? `${n === POSTMORTEM_CUT ? "The latest " : ""}${fmtInt(n)} incident${n === 1 ? "" : "s"} with a draft · ` : ""}the newest draft for each. Facts (timeline, durations) come from recorded data; the narrative is drafted by the model. Review before sharing.</>} />
      <QueryView query={q}>
        {({ items }) => items.length === 0 ? (
          <Empty headline="No postmortem drafts yet." icon={<IconPostmortem />}
            next="Mention the agent with @agent postmortem in an incident's Slack thread, and the draft appears here." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Drafted</TableHead><TableHead>Incident</TableHead><TableHead>Namespace</TableHead><TableHead>Severity</TableHead>
                <TableHead>Requested by</TableHead><TableHead>Backend</TableHead><TableHead className="num">Revisions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((r) => (
                <TableRow key={r.incident_id} data-tone={tone(r.severity) || undefined}>
                  <TableCell className="when" label="Drafted"><When at={r.created_at} now={now} /></TableCell>
                  <TableCell className="primary" label="Incident">
                    <Link to={`/incidents/${r.incident_id}/postmortem`}><Breakable name={r.alertname} /></Link>
                    <div className="sub"><Link to={`/incidents/${r.incident_id}`}>Incident #{r.incident_id}</Link></div>
                  </TableCell>
                  <TableCell className="ns mono" label="Namespace" translate="no">{r.namespace ?? "—"}</TableCell>
                  <TableCell className="sev" label="Severity"><SeverityBadge severity={r.severity} /></TableCell>
                  <TableCell label="Requested by">{r.requested_by ? <Who p={r.requested_by} /> : <span className="meta">automatic</span>}</TableCell>
                  <TableCell className="mono" label="Backend" translate="no">{r.backend ?? "unknown"}</TableCell>
                  <TableCell className="num" label="Revisions">{r.revisions}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </QueryView>
    </>
  );
}
