import { Link } from "react-router";
import type { components } from "../../api/schema";
import { fmtElapsed } from "../../lib/format";
import { cap } from "../../lib/words";
import { Aside, Section } from "../../ui/page";
import { Kv, Line, Lines } from "../../ui/rows";
import { leaseWord } from "./Budget";
import { notANode } from "../../lib/hosts";
import { clusterTo, k8sWords, noAgentFlag, roleOf, type Card } from "./facts";

type History = components["schemas"]["HostHistory"] | null;
const NO = <span className="nj-muted">no report</span>;

/** The disk and where it is going, in the words of the record: a forecast the agent wrote is printed as it came. */
function disk(c: Card, history: History) {
  const d = c.host?.disk;
  if (!c.host) return NO;
  if (!d) return "no figure";
  const r = history?.root_disk;
  const days = r?.days_to_full;
  return `${d.used_pct}%${days != null ? `, full in ${days < 1 ? "less than a day" : Math.round(days) === 1 ? "about 1 day" : `about ${Math.round(days)} days`}` : r?.forecast ? `, ${r.forecast}` : ""}`;
}

/** What a host is, as facts under a head: its place, its pods, its load, its agent; and what moved in the day. */
export function Pane({ c, history }: { c: Card; history: History }) {
  const h = c.host;
  const rows: [string, React.ReactNode][] = [
    ["Role", cap(roleOf(c))],
    ...(c.holds.length ? [["Holds", cap(c.holds.map(leaseWord).join(", "))] as [string, React.ReactNode]] : []),
    ["Cluster", c.cluster ? <Link className="nj-link" to={clusterTo(c.cluster)} translate="no">{c.cluster}</Link> : "none, a machine on its own"],
    ...(c.cluster ? [["Kubernetes says", notANode(c) ? `it is not a node of ${c.cluster}` : k8sWords(c, false)] as [string, React.ReactNode]] : []),
    ...(c.k8s ? [["Pods", c.pods ? String(c.pods.count) : <span className="nj-muted">not read</span>] as [string, React.ReactNode]] : []),
    ["Load", h ? (h.load.length ? h.load.map((l) => l.toFixed(2)).join(", ") : "not reported") : NO],
    ["Up", h ? (h.uptime_hours === null ? "not reported" : fmtElapsed(h.uptime_hours * 3_600_000)) : NO],
    ["Disk", disk(c, history)],
    ["Swap", h ? h.swap : NO],
    ...(c.k8s?.taints.length ? [["Taints", <span translate="no" key="t">{c.k8s.taints.join(", ")}</span>] as [string, React.ReactNode]] : []),
    ["Host agent", c.agent ? `version ${c.agent.version ?? "not known"}` : <span className="nj-muted">{noAgentFlag(c) ? "none reports from it" : "not read"}</span>],
    ...(c.agent && !c.cluster ? [["May restart", c.agent.units.length ? <span translate="no" key="u">{c.agent.units.join(", ")}</span> : "nothing"] as [string, React.ReactNode]] : []),
    ...(h ? [["Last report", `${fmtElapsed(h.age_seconds * 1000)} ago`] as [string, React.ReactNode]] : []),
  ];
  return (
    <Aside label="Details">
      <Kv rows={rows} />
      <Section title="Changed in 24 hours" id="history">
        {history === null ? <p className="nj-muted">The history could not be read.</p>
          : history.lowest.length === 0 ? <p className="nj-muted">There is no history yet, so what moved is not known.</p>
          : !c.host || c.host.age_seconds > 86_400 ? <p className="nj-muted">No report in these 24 hours.</p>
          : history.moved.length === 0 ? <p className="nj-muted">Nothing moved by 10 Mi or more.</p>
          : <Lines>{history.moved.map((m, i) => <Line key={i} title={<span translate="no">{m.name}</span>} sub={`${m.start} to ${m.end}`} end={m.change} />)}</Lines>}
      </Section>
    </Aside>
  );
}
