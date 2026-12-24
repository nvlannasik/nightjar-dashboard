import { useState } from "react";
import { Link } from "react-router";
import type { components } from "../../api/schema";
import { fmtDuration } from "../../lib/format";
import { progressView } from "../../lib/progress";
import { titleOf } from "../../lib/titles";
import { count } from "../../lib/words";
import { Row, Rows } from "../../ui/rows";
import { Sev, State, Track } from "../../ui/status";

type R = components["schemas"]["IncidentRow"];

export const OPEN_MAX = 5;

/** The rows whose stage changed since they were last drawn: the page says so once, and does not say it again for the minute ticking. */
function useChanged(rows: R[]): Set<number> {
  const [seen, setSeen] = useState({ stages: new Map<number, string>(), changed: new Set<number>() });
  const stages = new Map(rows.map((r) => [r.id, r.progress.stage]));
  if ([...stages].some(([id, s]) => seen.stages.get(id) !== s) || stages.size !== seen.stages.size) {
    const changed = new Set(seen.changed);
    for (const [id, s] of stages) if (seen.stages.has(id) && seen.stages.get(id) !== s) changed.add(id);
    setSeen({ stages, changed });
  }
  return seen.changed;
}

const since = (r: R, now: Date) => fmtDuration(now.getTime() - Date.parse(r.fired_at ?? r.created_at));

/** What is open besides the decision: those that wait first, then the API's order, five at most. */
export function OpenList({ rows, more, clusters, now }: { rows: R[]; more: number; clusters: boolean; now: Date }) {
  const shown = rows.slice(0, OPEN_MAX);
  const changed = useChanged(shown);
  const hidden = more + rows.length - shown.length;
  return (
    <>
      {shown.length > 0 && (
        <Rows>
          {shown.map((r) => {
            const v = progressView(r.progress, now);
            return (
              <Row key={r.id} to={`/incidents/${r.id}`} lead={<Sev severity={r.severity} />} title={titleOf(r)} changed={changed.has(r.id)} end={since(r, now)}
                sub={<span translate="no">{[r.alertname, r.namespace, clusters ? r.cluster : null].filter(Boolean).join(", ")}</span>}>
                <Track steps={v.steps} label={v.words} />
                <State kind={v.kind} bare>{v.words}</State>
              </Row>
            );
          })}
        </Rows>
      )}
      {hidden > 0 && <p><Link className="nj-link" to="/incidents?resolved=false">{count(hidden)} more {hidden === 1 ? "is" : "are"} open</Link></p>}
    </>
  );
}
