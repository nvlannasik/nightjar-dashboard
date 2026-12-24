import type { UseQueryResult } from "@tanstack/react-query";
import { Link } from "react-router";
import type { components } from "../../api/schema";
import { describeFix, firstSentence, titleOf } from "../../lib/titles";
import { count } from "../../lib/words";
import { fmtElapsed } from "../../lib/format";
import { progressView } from "../../lib/progress";
import { Block } from "../../ui/block";
import { LinkButton } from "../../ui/button";
import { Bone } from "../../ui/read";

type Row = components["schemas"]["IncidentRow"];
type Detail = components["schemas"]["IncidentDetail"];

const left = (until: string | null, now: Date) => {
  const ms = until ? Date.parse(until) - now.getTime() : NaN;
  return Number.isFinite(ms) && ms > 0 ? `${fmtElapsed(ms)} left` : null;
};

/** What the agent proposes: the last remediation still waiting for a yes, else the last one. */
const proposal = (d: Detail) => d.remediations.findLast((r) => r.status === "proposed") ?? d.remediations.at(-1);

/**
 * The one thing that needs a person: the oldest proposal still open for approval. It says what the fix does and
 * why, and leads to the incident, where everything the decision needs is on the screen and where it is made.
 * `small` is the same block in a pane beside a list: for any incident whose fix is waiting, under way or failed
 * (nothing for the others), with no button, the way to the incident being the pane's own.
 */
export function Decision({ row, detail, now, small = false }: { row: Row; detail: UseQueryResult<Detail>; now: Date; small?: boolean }) {
  const to = `/incidents/${row.id}`;
  const d = detail.data;
  const r = d && proposal(d);
  const v = progressView(row.progress, now);
  const kind = v.kind === "needs" ? "needs" : v.kind === "working" || v.kind === "failed" ? v.kind : null;
  if (!kind || (!small && kind !== "needs")) return null;
  const ends = left(row.progress.until, now);
  const ago = r ? `proposed ${fmtElapsed(now.getTime() - Date.parse(r.created_at))} ago` : null;
  const meta = [ago, ends].filter(Boolean).join(", ") || undefined;
  const title = kind === "needs" ? "Needs your approval" : v.words;
  const actions = small ? undefined : <LinkButton to={to} kind="primary">{!d && detail.isError ? "Open the incident" : "Review the fix"}</LinkButton>;
  if (!d && detail.isError) {
    return <Block kind={kind} small={small} title={title} meta={meta} what={titleOf(row)} why="What the agent proposes could not be read." actions={actions} />;
  }
  const fix = r ? describeFix(r) : null;
  // No remediation on record: the row still waits (its stage says so), and the incident page is the place to look.
  const what = !d ? <Bone w="min(420px, 90%)" h={22} /> : fix?.what ?? titleOf(row);
  const why = !d ? <Bone w="min(560px, 100%)" h={16} /> : fix?.why ?? (small ? undefined : firstSentence(row.root_cause ?? "") || undefined);
  return <Block kind={kind} small={small} title={title} meta={meta} what={what} why={why} actions={actions} />;
}

/** Others wait as well; they are in the open list. */
export const MoreWaiting = ({ n }: { n: number }) =>
  n > 0 ? <p><Link className="nj-link" to="/incidents?resolved=false">{count(n)} more {n === 1 ? "waits" : "wait"} for you</Link></p> : null;
