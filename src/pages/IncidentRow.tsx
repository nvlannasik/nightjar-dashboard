import type { ReactNode } from "react";
import type { components } from "../api/schema";
import { progressView } from "../lib/progress";
import { titleOf } from "../lib/titles";
import { Row } from "../ui/rows";
import { Sev, State, Track } from "../ui/status";

export type IncidentRowData = components["schemas"]["IncidentRow"];

/** How long it has been open, or how long it lasted. */
export const lasted = (r: IncidentRowData, now: Date) =>
  (r.resolved_at ? Date.parse(r.resolved_at) : now.getTime()) - Date.parse(r.fired_at ?? r.created_at);

/** One incident as a row, in the Overview and in the list: how bad, what, where, how far it is, and `end`. */
export function IncidentRow({ r, now, clusters, changed, current, onPoint, onLeave, end }: {
  r: IncidentRowData; now: Date; clusters: boolean; changed?: boolean; current?: boolean; onPoint?: () => void; onLeave?: () => void; end: ReactNode;
}) {
  const v = progressView(r.progress, now);
  return (
    <Row to={`/incidents/${r.id}`} lead={<Sev severity={r.severity} />} title={titleOf(r)} changed={changed} current={current} onPoint={onPoint} onLeave={onLeave} end={end}
      sub={<span translate="no">{[r.alertname, r.namespace, clusters ? r.cluster : null].filter(Boolean).join(", ")}</span>}>
      <Track steps={v.steps} label={v.words} />
      <State kind={v.kind} bare>{v.words}</State>
    </Row>
  );
}
