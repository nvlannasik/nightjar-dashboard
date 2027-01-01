import type { ReactNode } from "react";
import { Link } from "react-router";
import type { components } from "../../api/schema";
import { progressView } from "../../lib/progress";
import { alertLine, titleOf } from "../../lib/titles";
import { Bar } from "../../ui/figures";
import { Section } from "../../ui/page";
import { Line, Lines } from "../../ui/rows";
import { State } from "../../ui/status";
import { When } from "../../ui/time";
import { WINDOW_LABEL } from "./series";

type O = components["schemas"]["Overview"];
type Row = components["schemas"]["IncidentRow"];

const RECURRING_MAX = 5;
const RESOLVED_MAX = 5;

const filter = (r: { alertname: string; namespace: string | null }) =>
  `/incidents?alertname=${encodeURIComponent(r.alertname)}${r.namespace ? `&namespace=${encodeURIComponent(r.namespace)}` : ""}`;

/** The alerts that fired at least twice, the most often first, each a link to its own list. */
export function Recurring({ o, now, more }: { o: O; now: Date; more?: ReactNode }) {
  const rows = o.recurring.filter((r) => r.count >= 2).sort((a, b) => b.count - a.count).slice(0, RECURRING_MAX);
  const most = rows[0]?.count ?? 0;
  const window = WINDOW_LABEL[o.range];
  return (
    <Section title="What keeps coming back" more={more}>
      {rows.length === 0 ? <p className="nj-muted">{o.total === 0 ? `No alert fired in these ${window}.` : `Every alert in these ${window} fired once.`}</p> : (
        <Lines>
          {rows.map((r) => (
            <Line key={`${r.alertname}/${r.namespace}`} to={filter(r)} title={titleOf(r)} sub={<span translate="no">{[r.alertname, r.namespace].filter(Boolean).join(", ")}</span>}
              fill={<Bar of={most * 1.15} value={r.count} />} end={<><span className="nj-sr">last </span><When at={r.last_seen} now={now} /></>} />
          ))}
        </Lines>
      )}
    </Section>
  );
}

/** The newest that ended, with how: the words of the incident's progress, with the mark of its kind. */
export function Resolved({ rows, now }: { rows: Row[]; now: Date }) {
  return (
    <Section title="Recently resolved" more={<Link className="nj-link" to="/incidents">All incidents</Link>}>
      {rows.length === 0 ? <p className="nj-muted">Nothing has been resolved yet.</p> : (
        <Lines>
          {rows.slice(0, RESOLVED_MAX).map((r) => {
            const v = progressView(r.progress, now);
            return <Line key={r.id} to={`/incidents/${r.id}`} title={titleOf(r)} sub={alertLine(r) ? <span translate="no">{alertLine(r)}</span> : undefined} w={158} fill={<State kind={v.kind}>{v.words}</State>} end={<When at={r.resolved_at} now={now} />} />;
          })}
        </Lines>
      )}
    </Section>
  );
}

