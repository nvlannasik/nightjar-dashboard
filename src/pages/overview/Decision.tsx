import type { UseQueryResult } from "@tanstack/react-query";
import { Link } from "react-router";
import type { components } from "../../api/schema";
import { alertLine, describeFix, firstSentence, titleOf } from "../../lib/titles";
import { count } from "../../lib/words";
import { fmtElapsed } from "../../lib/format";
import { progressView } from "../../lib/progress";
import { Block, type BlockProps } from "../../ui/block";
import type { ReactNode } from "react";
import { LinkButton } from "../../ui/button";
import { Bone } from "../../ui/read";
import { troubleOf } from "../incident/way";

type Row = Pick<components["schemas"]["IncidentRow"], "id" | "alertname" | "namespace" | "progress"> & { root_cause?: string | null };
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
 * (nothing for the others), its state in words and, for a waiting one, the same button.
 */
export function Decision(p: Parameters<typeof decisionBlock>[0]) {
  const block = decisionBlock(p);
  return block && <Block {...block} />;
}

/** The incident's title, and under a headline the alert's own name. */
const named = (row: Row): ReactNode => {
  const a = alertLine(row);
  return a ? <>{titleOf(row)}<br /><span className="nj-muted nj-small" translate="no">{a}</span></> : titleOf(row);
};

/**
 * The block's words, for whoever draws it: the incident page draws the same element for every state, so that it
 * changes its colours instead of being replaced. `actions` stands in for the link to the incident.
 */
export function decisionBlock({ row, detail, now, small = false, actions: own }: {
  row: Row; detail: UseQueryResult<Detail>; now: Date; small?: boolean; actions?: ReactNode;
}): BlockProps | null {
  // Beside a list, and on the incident's own page (it passes its own actions), the title and the alert stand above the block already.
  const above = small || own !== undefined;
  const to = `/incidents/${row.id}`;
  const d = detail.data;
  const r = d && proposal(d);
  const v = progressView(row.progress, now);
  const kind = v.kind === "needs" ? "needs" : v.kind === "working" || v.kind === "failed" ? v.kind : null;
  if (!kind || (!small && kind !== "needs")) return null;
  const ends = left(row.progress.until, now);
  const ago = r ? `proposed ${fmtElapsed(now.getTime() - Date.parse(r.created_at))} ago` : null;
  const checking = row.progress.stage === "checking";
  // In a pane the state is in words: what is being checked, and for how long still.
  // The stage says only that the fix needs a look; where the fix is read, the precise word stands.
  const title = kind === "needs" ? "Needs your approval" : checking ? "Checking the fix" : kind === "failed" && r && troubleOf(r) || v.words;
  const meta = (checking ? v.words.split(", ").slice(1).join(", ") || v.words : [ago, ends].filter(Boolean).join(", ")) || undefined;
  const actions = own ?? (small && kind !== "needs" ? undefined : <LinkButton to={to} kind="primary">{!d && detail.isError ? "Open the incident" : "Review the fix"}</LinkButton>);
  const block = { kind, small, titled: small, title, meta } as const;
  // Beside a list the title above says what the incident is: a block with nothing to add says only its state.
  if (!d && detail.isError) {
    return { ...block, what: above ? undefined : named(row), why: "What the agent proposes could not be read.", actions };
  }
  const fix = r ? describeFix(r) : null;
  // No remediation on record: the row still waits (its stage says so), and the incident page is the place to look.
  const what = !d ? <Bone w="min(420px, 90%)" h={22} /> : fix?.what ?? (above ? undefined : named(row));
  const why = !d ? <Bone w="min(560px, 100%)" h={16} /> : fix?.why ?? (small ? undefined : firstSentence(row.root_cause ?? "") || undefined);
  return { ...block, what, why, actions };
}

/** Others wait as well; they are in the open list. */
export const MoreWaiting = ({ n }: { n: number }) =>
  n > 0 ? <p><Link className="nj-link" to="/incidents?resolved=false">{count(n)} more {n === 1 ? "waits" : "wait"} for you</Link></p> : null;
