import { useContext } from "react";
import type { components } from "../../api/schema";
import { describeFix } from "../../lib/titles";
import { Section } from "../../ui/page";
import { Kv } from "../../ui/rows";
import { At } from "../../ui/time";
import { Who } from "../../ui/who";
import { Linkified } from "../../text/mrkdwn";
import { KEPT, Params } from "./params";

import { CheckAwaited } from "./useUnchecked";
import { checkView, fixView, queued } from "./way";

type D = components["schemas"]["IncidentDetail"];
type R = D["remediations"][number];

function verdict(r: R, now: Date): string | null {
  const v = checkView(r, now);
  switch (v.kind) {
    case "verdict": return [v.verdict, v.detail].filter(Boolean).join(": ");
    case "awaiting": return "Waiting for the pull request to be merged and applied";
    case "expired": return ["The change was never applied", v.detail].filter(Boolean).join(": ");
    case "noverdict": return ["No verdict", v.detail].filter(Boolean).join(": ");
    case "checking": return v.overdue ? "The check is overdue" : "Being checked";
    default: return null;
  }
}

function Fix({ d, r, now, one, n, waiting }: { d: D; r: R; now: Date; one: boolean; n: number; waiting: boolean }) {
  const fix = describeFix(r);
  const view = fixView(d, r, now, one, n, waiting);
  const said = verdict(r, now);
  const sent = Object.keys(r.params ?? {}).some((k) => !KEPT.has(k)) ? Object.fromEntries(Object.entries(r.params).filter(([k]) => !KEPT.has(k))) : null;
  const rows: [string, React.ReactNode][] = [["State", view.title + (view.note ? `, ${view.note}` : "")], ["Action", <code key="act" translate="no">{r.action}</code>]];
  if (fix.why) rows.push(["Why", fix.why]);
  if (r.approved_by) rows.push(["Decided by", <Who key="who" p={r.approved_by} />]);
  if (r.executed_at) rows.push([queued(r) ? "Queued" : "Ran", <At key="at" at={r.executed_at} now={now} />]);
  if (said) rows.push(["Check", said]);
  if (r.result) rows.push(["Result", <Linkified key="res" text={r.result} />]);
  return (
    <div className="nj-panel">
      <p><b>{one ? "" : `Fix ${n}: `}{fix.what}</b>{fix.target && <> <span className="nj-muted" translate="no">{fix.target}</span></>}</p>
      <Kv rows={rows} />
      {r.has_backup && <p className="nj-muted">The deleted object&rsquo;s manifest is kept in the Slack thread and the database.</p>}
      {sent && <details><summary>What was sent</summary><Params params={sent} /></details>}
    </div>
  );
}

/** Every fix in full, oldest first. */
export function Fixes({ d, now }: { d: D; now: Date }) {
  const awaited = useContext(CheckAwaited);
  if (d.remediations.length === 0) return null;
  const rs = [...d.remediations].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id - b.id);
  return (
    <Section title="Fixes" id="remediation">
      {rs.map((r, i) => <Fix key={r.id} d={d} r={r} now={now} one={rs.length === 1} n={i + 1} waiting={awaited && i === rs.length - 1} />)}
    </Section>
  );
}
