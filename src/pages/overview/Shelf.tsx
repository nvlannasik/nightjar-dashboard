import type { components } from "../../api/schema";
import { fmtDuration, fmtInt, fmtPct } from "../../lib/format";
import { Delta, StatList } from "../../ui/stats";

type O = components["schemas"]["Overview"];

// The shelf answers the only question that can need an answer right now (how many are still
// open) in the first line of data, and carries the page's toned figures: a tone on every tile is
// a tone on none.
export function Shelf({ o }: { o: O }) {
  const vs = `prev ${o.range}`;
  const open = o.total - o.resolved;
  const { recovered, unchanged, worse, inconclusive } = o.verdicts;
  // The denominator is the checks that REACHED a verdict: a pending one is neither a failure nor
  // a success, and counting it as either moves the percentage for a reason nobody did.
  const verdicts = recovered + unchanged + worse + inconclusive;
  const calls = o.remediations.succeeded + o.remediations.failed;
  const resolvedPct = o.total ? (o.resolved / o.total) * 100 : null;
  const prevResolvedPct = o.previous.total ? ((o.previous.total - o.previous.open) / o.previous.total) * 100 : null;
  return (
    <StatList items={[
      {
        label: "Open", value: fmtInt(open), sub: `of ${fmtInt(o.total)} investigated`,
        tone: open > 0 ? "critical" : undefined,
        delta: <Delta current={open} previous={o.previous.open} better="lower" vs={vs} />,
        href: "/incidents?resolved=false", hrefLabel: `Open — see the ${fmtInt(open)} incidents still firing`,
        lead: true,
      },
      {
        label: "Resolved", value: fmtPct(o.resolved, o.total), sub: `${fmtInt(o.resolved)} of ${fmtInt(o.total)}`,
        delta: <Delta current={resolvedPct} previous={prevResolvedPct} better="higher" unit="pp" vs={vs} />,
        href: "/incidents?resolved=true", hrefLabel: `Resolved — see the ${fmtInt(o.resolved)} incidents that closed`,
      },
      {
        label: "Mean time to resolve", value: fmtDuration(o.mttr_ms), // The API measures from the alert's start (fired_at), not from when the agent stored the incident.
        sub: `fired to resolved · ${fmtInt(o.resolved)} resolved`,
        delta: <Delta current={o.mttr_ms} previous={o.previous.mttr_ms} better="lower" unit="duration" vs={vs} />,
      },
      {
        // The tile reports what the cluster did (verdicts), not what the API returned: a restart
        // that answers 200 and changes nothing is not a success. The call counts are the sub-line.
        label: "Remediation verified", value: fmtPct(recovered, verdicts),
        sub: `${fmtInt(recovered)} of ${fmtInt(verdicts)} recovered · ${fmtInt(o.remediations.succeeded)} of ${fmtInt(calls)} calls succeeded`,
        // One remediation that left the workload worse outranks whatever the percentage says.
        tone: worse > 0 ? "critical" : undefined,
      },
    ]} />
  );
}
