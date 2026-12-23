import type { components } from "../../api/schema";
import { IconWrench } from "../../app/icons";
import { fmtDuration } from "../../lib/format";
import { Empty, Panel } from "../../ui/blocks";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../ui/table";
import { Dash, ToneBadge, tone } from "../../ui/tone";
import { When } from "../../ui/time";
import { Linkified } from "../../text/mrkdwn";
import { checkView } from "./lifecycle";

type R = components["schemas"]["Remediation"];
type P = components["schemas"]["Person"];

/** A Slack id as its name when the lookup had one, the id kept beside it for matching the config. */
export const Who = ({ p }: { p: P | null }) => {
  if (!p) return <Dash />;
  return p.name ? <>{p.name} <span className="meta" translate="no">{p.id}</span></> : <code translate="no">{p.id}</code>;
};

// Written by a model: any JSON. Text only, and a value that is not a string is shown as JSON.
const show = (v: unknown): string => (typeof v === "string" ? v : (JSON.stringify(v) ?? String(v)));
function Params({ params }: { params: R["params"] | null }) {
  const entries = Object.entries(params ?? {});
  if (entries.length === 0) return null;
  return (
    <dl className="kv" translate="no">
      {entries.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{show(v)}</dd></div>)}
    </dl>
  );
}

/**
 * What the cluster did about a remediation, or why that is not known yet (see `checkView`, which
 * the lifecycle's Verified step reads too). A check that has not concluded has no tone.
 */
function VerdictCell({ r, now }: { r: R; now: Date }) {
  const v = checkView(r, now);
  const sub = (d: string | null) => d && <div className="sub">{d}</div>;
  switch (v.kind) {
    case "none": return <Dash />;
    case "verdict": return <><ToneBadge label={v.verdict} />{sub(v.detail)}</>;
    case "awaiting": return <><span className="badge">waiting for the PR</span>{sub("verification starts once Flux runs the change")}</>;
    case "expired": return <><span className="badge">not applied</span>{sub(v.detail)}</>;
    case "noverdict": return <><span className="badge">no verdict</span>{sub(v.detail)}</>;
    case "checking": return <><span className="badge">checking</span>{sub(v.overdue ? "check overdue" : v.waitMs === null ? null : `next check in ${fmtDuration(v.waitMs)}`)}</>;
  }
}

// The row takes its VERDICT's tone. A check that exists but has not concluded tones it not at all:
// falling back to the status painted "it worked" on a change nothing had looked at yet.
const rowTone = (r: R) => tone(r.check?.verdict ?? (r.check ? "" : r.status));

export function Remediations({ rows, now }: { rows: R[]; now: Date }) {
  return (
    <Panel title="Remediation" id="remediation">
      {rows.length === 0 ? (
        <Empty headline="No remediation proposed." next="The agent investigated this alert but suggested no change." icon={<IconWrench />} />
      ) : (
        <Table phone="stack">
          <TableHeader><TableRow>{["Action", "Status", "Verdict", "Decided by", "Executed"].map((h) => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id} data-tone={rowTone(r) || undefined}>
                <TableCell label="Action" className="mono">
                  <span translate="no">{r.action}</span>
                  <Params params={r.params} />
                  {r.has_backup && <div className="sub">The deleted object&rsquo;s manifest is kept in the Slack thread and the database.</div>}
                </TableCell>
                <TableCell label="Status">
                  <ToneBadge label={r.status} />
                  {r.result && <div className="sub"><Linkified text={r.result} /></div>}
                </TableCell>
                <TableCell label="Verdict"><VerdictCell r={r} now={now} /></TableCell>
                <TableCell label="Decided by"><Who p={r.approved_by} /></TableCell>
                <TableCell label="Executed" className="when"><When at={r.executed_at} now={now} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Panel>
  );
}
