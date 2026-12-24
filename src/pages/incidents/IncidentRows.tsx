import type { ReactNode } from "react";
import { fmtDuration, fmtWhen } from "../../lib/format";
import { Section } from "../../ui/page";
import { Rows } from "../../ui/rows";
import { Tip } from "../../ui/tip";
import { IncidentRow, lasted, type IncidentRowData as R } from "../IncidentRow";

const dayNo = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000;

/** The reader's day of a time, in words: "Today", "Yesterday", "Sunday, December 20" (with the year when it is not this one). */
function dayName(at: string, now: Date): string {
  const d = new Date(at);
  const back = dayNo(now) - dayNo(d);
  if (back === 0) return "Today";
  if (back === 1) return "Yesterday";
  return d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", ...(d.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }) });
}

/** How long it has been open or took, said in full to a screen reader, with the exact times under the pointer. */
function Length({ r, now }: { r: R; now: Date }) {
  const d = fmtDuration(lasted(r, now));
  const times = ([["Fired", r.fired_at], ["Recorded", r.created_at], ["Resolved", r.resolved_at]] as const)
    .filter(([, at]) => at).map(([what, at]) => `${what} ${fmtWhen(at, now)}`).join(". ");
  return (
    <Tip content={times}>
      <span><span aria-hidden="true">{d}</span><span className="nj-sr">{r.resolved_at ? "took" : "open for"} {d}</span></span>
    </Tip>
  );
}

/**
 * The page's rows, one group for each day of `created_at`. It is that time, not `fired_at`, that the list's order,
 * its pages and its date filter are about: a group named for another time would disagree with the order it sits in.
 */
export function IncidentRows({ rows, now, clusters, changed, current, onPoint, onLeave }: {
  rows: R[]; now: Date; clusters: boolean; changed: ReadonlySet<number>; current?: number; onPoint: (id: number) => void; onLeave: () => void;
}): ReactNode {
  const groups: { name: string; rows: R[] }[] = [];
  for (const r of rows) {
    const name = dayName(r.created_at, now);
    const last = groups.at(-1);
    if (last?.name === name) last.rows.push(r); else groups.push({ name, rows: [r] });
  }
  return groups.map((g) => (
    <Section key={g.name} title={g.name}>
      <Rows>
        {g.rows.map((r) => (
          <IncidentRow key={r.id} r={r} now={now} clusters={clusters} changed={changed.has(r.id)} current={r.id === current} onPoint={() => onPoint(r.id)} onLeave={onLeave} end={<Length r={r} now={now} />} />
        ))}
      </Rows>
    </Section>
  ));
}
