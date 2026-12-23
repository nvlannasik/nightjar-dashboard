import { useEffect } from "react";
import { Link, useLocation, useParams } from "react-router";
import { IconSearch } from "../app/icons";
import { ApiError } from "../api/client";
import { useHarness, useIncident } from "../api/queries";
import type { components } from "../api/schema";
import { atLeast, useMe } from "../auth/useMe";
import { fmtCompact, fmtDuration, fmtInt } from "../lib/format";
import { useNow } from "../lib/useNow";
import { Empty, PageHead } from "../ui/blocks";
import { QueryView } from "../ui/query";
import { StatList } from "../ui/stats";
import type { Stat } from "../ui/stats";
import { SeverityBadge, StateBadge } from "../ui/tone";
import { Rca } from "../text/RcaView";
import { Changes } from "./incident/Changes";
import { Feedback } from "./incident/Feedback";
import { Harness, harnessEvents } from "./incident/Harness";
import { lifecycle } from "./incident/lifecycle";
import { Lifecycle } from "./incident/Lifecycle";
import { Related } from "./incident/Related";
import { Remediations } from "./incident/Remediations";
import { safeHref } from "./incident/safeHref";
import { Usage } from "./incident/Usage";

type D = components["schemas"]["IncidentDetail"];

function NoSuch() {
  return (
    <div className="doc">
      <title>No such incident · Nightjar</title>
      <h1>No such incident.</h1>
      <p className="meta">It may have been removed, or the address is mistyped.</p>
      <p><Link to="/incidents">Back to the incident list</Link></p>
    </div>
  );
}

// app_redirect needs no workspace domain. Each component is encoded: a stray & or # in a value
// must not add a query parameter or a fragment.
const slackHref = (s: NonNullable<D["slack"]>) =>
  `https://slack.com/app_redirect?channel=${encodeURIComponent(s.channel)}&message_ts=${encodeURIComponent(s.thread_ts)}`;

function Actions({ d }: { d: D }) {
  const trace = safeHref(d.trace_url);
  const ext = { rel: "noreferrer noopener", target: "_blank" } as const;
  if (!d.parent_id && !d.slack && !trace && !d.has_postmortem) return null;
  return (
    <span className="page-actions">
      {d.parent_id && <Link className="standalone" to={`/incidents/${d.parent_id}`}>Merged into #{d.parent_id} →</Link>}
      {d.slack && <a className="standalone" href={slackHref(d.slack)} {...ext}>Open the Slack thread →</a>}
      {trace && <a className="standalone" href={trace} {...ext}>Open in Jaeger</a>}
      {d.has_postmortem && <Link className="standalone" to={`/incidents/${d.id}/postmortem`}>Postmortem draft →</Link>}
    </span>
  );
}

function facts(d: D, now: Date): Stat[] {
  const end = d.resolved_at ? Date.parse(d.resolved_at) : now.getTime();
  const calls = d.usage.reduce((a, b) => a + b.calls, 0);
  const tokens = d.usage.reduce((a, b) => a + b.input + b.output, 0);
  return [
    { label: "Namespace", value: d.namespace ?? "—", sub: d.cluster ? `cluster ${d.cluster}` : "where it fired", ident: true },
    // Still firing is not a duration of zero: the incident has been open this long and is not finished.
    { label: d.resolved_at ? "Time to resolve" : "Open for", value: fmtDuration(end - Date.parse(d.created_at)),
      sub: d.resolved_at ? "fired to resolved" : "still firing", tone: d.resolved_at ? undefined : "warning" },
    // No tone: "high" here is the agent's confidence, and the tone map reads it as a severity.
    { label: "Confidence", value: d.confidence ?? "—", sub: d.confidence ? "the agent's own rating" : "unrated" },
    { label: "Investigation", value: calls ? `${fmtInt(calls)} calls` : "—", sub: calls ? `${fmtCompact(tokens)} tokens` : "no model calls recorded" },
  ];
}

// Links, not bare anchors: following one is a navigation, so the address names the panel (it can
// be pasted, reloaded and stepped back through), and the path, the query and the cache stay.
function Toc({ items }: { items: [id: string, label: string][] }) {
  return (
    <nav className="card toc" aria-label="On this page">
      <p className="toc-title">On this page</p>
      <ul>{items.map(([id, label]) => <li key={id}><Link to={`#${id}`}>{label}</Link></li>)}</ul>
    </nav>
  );
}

function Loaded({ id }: { id: number }) {
  const q = useIncident(id);
  const now = useNow();
  // A read_only user's request would be a 403, and a 403 replaces the whole page with Forbidden.
  const role = useMe().data?.user.role;
  const dev = !!role && atLeast(role, "developer");
  const h = useHarness(id, dev);
  const missing = h.error instanceof ApiError && h.error.status === 404;
  const showHarness = dev && !missing && (!h.data || harnessEvents(h.data.items).length > 0);
  // The panels are not there until the data is: a hash in the address scrolls once they are, and
  // once per navigation (not on every refetch).
  const { hash, key } = useLocation();
  const ready = q.data !== undefined;
  useEffect(() => {
    if (ready && hash) document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView();
  }, [ready, hash, key]);
  const gone = q.data === undefined && q.error instanceof ApiError && q.error.status === 404;
  const d = q.data;
  return (
    <>
      {!gone && <>
        <title>{`${d ? d.alertname : `Incident #${id}`} · Nightjar`}</title>
        <PageHead eyebrow={`Incident #${id}`} title={d ? d.alertname : `Incident #${id}`} code />
      </>}
      <QueryView query={q} notFound={<NoSuch />}>
        {(d) => {
          const rca = d.rca.trim() !== "";
          return (
            <>
              <div className="title-meta">
                <SeverityBadge severity={d.severity} />
                <StateBadge resolvedAt={d.resolved_at} />
                {d.cluster && <span className="badge" translate="no">☸ {d.cluster}</span>}
                <Actions d={d} />
              </div>
              <Lifecycle steps={lifecycle(d, now)} />
              {/* The facts come first in the markup and sit BESIDE the analysis where there is room. */}
              <div className="detail">
                <aside className="detail-side" aria-label="Incident facts">
                  <StatList items={facts(d, now)} variant="facts" />
                  <Toc items={[
                    ["rca", "Root cause analysis"],
                    ...(d.changes ? [["changes", "Recent changes"] as [string, string]] : []),
                    ...(d.children.length ? [["related", "Related alerts"] as [string, string]] : []),
                    ["remediation", `Remediation${d.remediations.length ? ` · ${d.remediations.length}` : ""}`],
                    ["feedback", `On-call feedback${d.feedback.length ? ` · ${d.feedback.length}` : ""}`],
                    ...(d.usage.length ? [["usage", "LLM usage"] as [string, string]] : []),
                    ...(showHarness ? [["harness", "What the harness did"] as [string, string]] : []),
                  ]} />
                </aside>
                <div className="detail-main">
                  <section className="card rca-card" id="rca">
                    <header className="card-head"><h2 className="card-title">Root cause analysis</h2></header>
                    {rca ? <Rca text={d.rca} /> : (
                      <Empty headline="No analysis recorded." next="The investigation ended before it produced one — the Slack thread has the run." icon={<IconSearch />} />
                    )}
                  </section>
                  {d.changes && <Changes changes={d.changes} now={now} />}
                  {d.children.length > 0 && <Related rows={d.children} now={now} />}
                </div>
              </div>
              <Remediations rows={d.remediations} now={now} />
              <Feedback rows={d.feedback} now={now} />
              {d.usage.length > 0 && <Usage lines={d.usage} />}
              {showHarness && <Harness query={h} />}
            </>
          );
        }}
      </QueryView>
    </>
  );
}

export function Incident() {
  const raw = useParams().id ?? "";
  // Only a positive integer the API can take; anything else is answered without a request.
  const id = /^[1-9]\d*$/.test(raw) ? Number(raw) : NaN;
  return Number.isSafeInteger(id) ? <Loaded id={id} /> : <NoSuch />;
}
