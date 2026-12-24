import { ratedConfidence } from "../../text/analysis";
import type { components } from "../../api/schema";
import { fmtCompact, fmtInt, fmtUsd, unreported } from "../../lib/format";
import { safeHref } from "../../lib/safeHref";
import { slackHref } from "../../lib/slack";
import { Aside, OnThisPage, Section } from "../../ui/page";
import { Kv, Links } from "../../ui/rows";
import { At } from "../../ui/time";
import { Who } from "../../ui/who";
import { clockOf, startOf } from "./way";

type D = components["schemas"]["IncidentDetail"];

/** What the pane lists for the page: a section's name, its address and, where there is one, how many. */
export type Entry = { id: string; title: string; count?: string };

export function Pane({ d, now, entries }: { d: D; now: Date; entries: Entry[] }) {
  const start = startOf(d);
  const calls = d.usage.reduce((a, b) => a + b.calls, 0);
  const counted = d.usage.filter((l) => !unreported(l));
  const tokens = counted.reduce((a, b) => a + b.input + b.output, 0);
  const priced = d.usage.flatMap((l) => (l.cost_usd === null ? [] : [l.cost_usd]));
  const confirmed = d.feedback.findLast((f) => f.outcome === "resolved")?.from;
  const rows: [string, React.ReactNode][] = [
    [start.fired ? "Started" : "Recorded", <At key="at" at={start.at} now={now} />],
    ["Namespace", d.namespace ? <span translate="no">{d.namespace}</span> : "—"],
    ["Cluster", d.cluster ? <span translate="no">{d.cluster}</span> : "—"],
    ["Confidence", ratedConfidence(d.confidence) ?? "not rated"],
    ["Model calls", calls ? fmtInt(calls) : "none recorded"],
    ["Tokens", !calls ? "—" : counted.length === 0 ? "not reported" : fmtCompact(tokens) + (counted.length < d.usage.length ? ", some not reported" : "")],
    ...(priced.length ? [["Cost", fmtUsd(priced.reduce((a, b) => a + b, 0))] as [string, React.ReactNode]] : []),
    ...(confirmed ? [["Confirmed by", <Who key="who" p={confirmed} />] as [string, React.ReactNode]] : []),
  ];
  const trace = safeHref(d.trace_url);
  const elsewhere = [
    ...(d.slack ? [{ label: "Slack thread", href: slackHref(d.slack), icon: "thread" as const }] : []),
    ...(trace ? [{ label: "Trace in Jaeger", href: trace, icon: "external" as const }] : []),
    ...(d.has_postmortem ? [{ label: "Postmortem draft", to: `/incidents/${d.id}/postmortem`, icon: "postmortems" as const }] : []),
  ];
  return (
    <Aside label="Details">
      <Kv rows={rows} />
      {!confirmed && <p className="nj-muted nj-small">Reply in the Slack thread to record what actually fixed it.</p>}
      {d.children.length > 0 && (
        <Section title="Fired with it" id="related">
          <Links items={d.children.map((c) => ({ label: c.alertname, to: `/incidents/${c.id}`, note: [c.resolved_at ? "resolved" : "open", c.fired_at ? clockOf(c.fired_at, start.at) : `recorded ${clockOf(c.created_at, start.at)}`].join(", ") }))} />
        </Section>
      )}
      <OnThisPage entries={entries} />
      {elsewhere.length > 0 && <Section title="Elsewhere"><Links items={elsewhere} /></Section>}
    </Aside>
  );
}
