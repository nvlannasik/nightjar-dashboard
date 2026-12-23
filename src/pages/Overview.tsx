import { Link, useSearchParams } from "react-router";
import { IconIncidents } from "../app/icons";
import { REFRESH_MS, useIncidents, useOverview } from "../api/queries";
import type { components } from "../api/schema";
import { LineChart } from "../charts/LineChart";
import { fmtInt } from "../lib/format";
import { useNow } from "../lib/useNow";
import { CardHead, Empty, PageHead, Seg } from "../ui/blocks";
import { QueryView } from "../ui/query";
import { IncidentTable } from "./incidents/IncidentTable";
import { Panels } from "./overview/Panels";
import { Shelf } from "./overview/Shelf";
import { TokenTable } from "./overview/Tokens";
import { RANGES, WINDOW_LABEL, bucketLabel, parseRange, DEFAULT_RANGE } from "./overview/series";

type O = components["schemas"]["Overview"];

const rangeTo = (r: string) => (r === DEFAULT_RANGE ? "/" : `/?range=${r}`);

function ChartCard({ o }: { o: O }) {
  const unit = `per ${o.bucket}`;
  return (
    <section className="card chart-card">
      <header className="chart-head">
        <p className="figure"><b>{fmtInt(o.total)}</b><span>incidents investigated</span></p>
        <span className="chart-window">Last {WINDOW_LABEL[o.range]} · {unit}</span>
      </header>
      <LineChart label={`incidents ${unit}`} points={o.series.map((p) => ({ label: bucketLabel(p.at, o.bucket), value: p.count }))} />
    </section>
  );
}

// Page 1 of the unfiltered list: the same cache entry the incident list reads.
function Recent({ now, q }: { now: Date; q: ReturnType<typeof useIncidents> }) {
  return (
    <section className="card flush">
      <CardHead title="Recent incidents" trailing={<Link className="standalone" to="/incidents">All incidents →</Link>} />
      <QueryView query={q}>
        {(page) => <IncidentTable rows={page.items} now={now}
          empty={<Empty headline="No incidents yet." next="The agent posts here once it has investigated its first alert." icon={<IconIncidents />} />} />}
      </QueryView>
    </section>
  );
}

export function Overview() {
  const range = parseRange(useSearchParams()[0].get("range"));
  const q = useOverview(range);
  const recent = useIncidents({}, { live: true });
  const now = useNow();
  return (
    <>
      <title>Overview · Nightjar</title>
      <PageHead eyebrow="Monitor" title="Overview"
        lede={`What the agent investigated in the last ${WINDOW_LABEL[range]}, and how it went.`}
        // The range governs every figure below it, and the note says how fresh they are.
        tools={<>
          {!q.isError && !recent.isError && <span className="page-note live">updates every {REFRESH_MS / 1000}s</span>}
          <Seg label="Time range" items={RANGES.map((r) => ({ label: r, to: rangeTo(r), current: r === range }))} />
        </>} />
      <QueryView query={q}>
        {(o) => <><Shelf o={o} /><ChartCard o={o} /><Panels o={o} now={now} /></>}
      </QueryView>
      {/* Each read stands alone: a list that can be read is not hidden by an overview that cannot. */}
      <Recent now={now} q={recent} />
      {q.data && q.data.tokens.calls > 0 && <TokenTable lines={q.data.tokens.by_backend} />}
    </>
  );
}
