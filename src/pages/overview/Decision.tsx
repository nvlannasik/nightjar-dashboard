import type { UseQueryResult } from "@tanstack/react-query";
import { Link } from "react-router";
import type { components } from "../../api/schema";
import { describeFix, firstSentence, titleOf } from "../../lib/titles";
import { count } from "../../lib/words";
import { fmtElapsed } from "../../lib/format";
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
 */
export function Decision({ row, detail, now }: { row: Row; detail: UseQueryResult<Detail>; now: Date }) {
  const to = `/incidents/${row.id}`;
  const d = detail.data;
  const r = d && proposal(d);
  const ends = left(row.progress.until, now);
  const ago = r ? `proposed ${fmtElapsed(now.getTime() - Date.parse(r.created_at))} ago` : null;
  const meta = [ago, ends].filter(Boolean).join(", ") || undefined;
  const title = "Needs your approval";
  if (!d && detail.isError) {
    return <Block kind="needs" title={title} meta={meta} what={titleOf(row)} why="What the agent proposes could not be read."
      actions={<LinkButton to={to} kind="primary">Open the incident</LinkButton>} />;
  }
  const fix = r ? describeFix(r) : null;
  // No remediation on record: the row still waits (its stage says so), and the incident page is the place to look.
  const what = !d ? <Bone w="min(420px, 90%)" h={22} /> : fix?.what ?? titleOf(row);
  const why = !d ? <Bone w="min(560px, 100%)" h={16} /> : fix?.why ?? (firstSentence(row.root_cause ?? "") || undefined);
  return <Block kind="needs" title={title} meta={meta} what={what} why={why} actions={<LinkButton to={to} kind="primary">Review the fix</LinkButton>} />;
}

/** Others wait as well; they are in the open list. */
export const MoreWaiting = ({ n }: { n: number }) =>
  n > 0 ? <p><Link className="nj-link" to="/incidents?resolved=false">{count(n)} more {n === 1 ? "waits" : "wait"} for you</Link></p> : null;
