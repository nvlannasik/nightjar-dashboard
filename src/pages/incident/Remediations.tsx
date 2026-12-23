import type { components } from "../../api/schema";
import { IconWrench } from "../../app/icons";
import { fmtDuration } from "../../lib/format";
import { Empty, Panel } from "../../ui/blocks";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../ui/table";
import { Dash, ToneBadge, tone } from "../../ui/tone";
import { When } from "../../ui/time";
import { Linkified } from "../../text/mrkdwn";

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
 * What the cluster did about a remediation, or why that is not known yet: a verdict; waiting for
 * the PR; not applied; checking (with when to look again); no verdict; never scheduled (a dash).
 * A check that has not concluded has no tone.
 */
function VerdictCell({ r, now }: { r: R; now: Date }) {
  const c = r.check;
  if (!c) return <Dash />;
  if (c.verdict) return <><ToneBadge label={c.verdict} />{c.detail && <div className="sub">{c.detail}</div>}</>;
  if (c.status === "awaiting") {
    return <><span className="badge">waiting for the PR</span><div className="sub">verification starts once Flux runs the change</div></>;
  }
  if (c.status === "expired") return <><span className="badge">not applied</span>{c.detail && <div className="sub">{c.detail}</div>}</>;
  // A check that stopped without concluding is not "checking": nothing is going to read it again.
  if (c.status === "abandoned" || c.status === "done") {
    return <><span className="badge">no verdict</span>{c.detail && <div className="sub">{c.detail}</div>}</>;
  }
  // due_at is in the FUTURE: a wait is a duration, and one already past is a poller that stopped.
  const wait = c.due_at ? Date.parse(c.due_at) - now.getTime() : null;
  const sub = wait === null ? "" : wait > 0 ? `next check in ${fmtDuration(wait)}` : "check overdue";
  return <><span className="badge">checking</span>{sub && <div className="sub">{sub}</div>}</>;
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
          <TableHeader><TableRow>{["Action", "Status", "Verdict", "Approved by", "Executed"].map((h) => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader>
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
                <TableCell label="Approved by"><Who p={r.approved_by} /></TableCell>
                <TableCell label="Executed" className="when"><When at={r.executed_at} now={now} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Panel>
  );
}
