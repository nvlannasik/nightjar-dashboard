import { Link } from "react-router";
import { IconRepeat } from "../../app/icons";
import type { components } from "../../api/schema";
import { DonutChart } from "../../charts/DonutChart";
import { fmtInt } from "../../lib/format";
import { Breakable, CardHead, Empty } from "../../ui/blocks";
import { Delta, StatList } from "../../ui/stats";
import { When } from "../../ui/time";
import { tone } from "../../ui/tone";
import { TokenCard } from "./Tokens";
import { WINDOW_LABEL } from "./series";

type O = components["schemas"]["Overview"];

// The severity mix, and what the humans who read the RCAs said: two facts about what the window
// turned out to BE. A severity is a filter the list already has, so each row leads to it.
function Outcomes({ o }: { o: O }) {
  const { worse, unchanged, inconclusive, pending } = o.verdicts;
  const vs = `prev ${o.range}`;
  return (
    <section className="card">
      <CardHead title="Outcomes" />
      <DonutChart label="incidents by severity" slices={o.severity.map((r) => ({
        label: r.severity, value: r.count, tone: tone(r.severity),
        href: `/incidents?severity=${encodeURIComponent(r.severity)}`,
      }))} />
      <StatList variant="pair" items={[
        {
          label: "Replies", value: fmtInt(o.feedback.total), sub: `${fmtInt(o.feedback.resolved)} confirmed fixed`,
          delta: <Delta current={o.feedback.total} previous={o.previous.feedback_total} better="higher" vs={vs} />,
        },
        // Not "failed" (that is the call erroring, on the tile above): the workload ending up
        // WORSE after a change the agent proposed. It keeps its place at zero, so a reader can
        // see that the answer is none instead of inferring it from an absence.
        {
          label: "Made it worse", value: fmtInt(worse), sub: `${fmtInt(unchanged)} not fixed · ${fmtInt(inconclusive + pending)} unverified`,
          tone: worse > 0 ? "critical" : undefined,
          // Only above zero: a link to an empty list is a dead end.
          ...(worse > 0 ? { href: "/incidents?verdict=worse", hrefLabel: `Made it worse — see the ${fmtInt(worse)} incidents a remediation left worse` } : {}),
        },
      ]} />
    </section>
  );
}

// Rows, not a table: the panel is a third of the page, and what a reader wants is the ranking,
// with where and when as the line under it.
function Recurring({ o, now }: { o: O; now: Date }) {
  return (
    <section className="card">
      <CardHead title="Most recurring" />
      {o.recurring.length === 0 ? (
        <Empty headline="Nothing has recurred." next={`No alert fired in the last ${WINDOW_LABEL[o.range]}.`} icon={<IconRepeat />} />
      ) : (
        <ol className="rank">
          {o.recurring.map((r, i) => (
            <li key={i}>
              <div>
                {/* "Show me those twelve" is the one question this panel raises. */}
                <Link to={`/incidents?alertname=${encodeURIComponent(r.alertname)}${r.namespace ? `&namespace=${encodeURIComponent(r.namespace)}` : ""}`}><Breakable name={r.alertname} /></Link>
                <span className="rank-sub"><span translate="no">{r.namespace ?? "—"}</span> · <When at={r.last_seen} now={now} /></span>
              </div>
              <span className="rank-n">×{fmtInt(r.count)}<span className="sr-only"> times</span></span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export function Panels({ o, now }: { o: O; now: Date }) {
  return <div className="panels"><Outcomes o={o} /><TokenCard tokens={o.tokens} /><Recurring o={o} now={now} /></div>;
}
