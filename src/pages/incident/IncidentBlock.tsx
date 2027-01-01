import type { ReactNode } from "react";
import type { components } from "../../api/schema";
import { describeFix } from "../../lib/titles";
import { progressView } from "../../lib/progress";
import { safeHref } from "../../lib/safeHref";
import { slackHref } from "../../lib/slack";
import { Block, type BlockProps } from "../../ui/block";
import { Button, LinkButton } from "../../ui/button";
import { decisionBlock } from "../overview/Decision";
import type { UseQueryResult } from "@tanstack/react-query";
import { isPullRequest, type Decision } from "./DecideDialog";
import { checkless, checkView, closing, HOST_REPORTS, queued, QUEUED, swept, whyUnknown, timeLeft, troubleOf } from "./way";

type D = components["schemas"]["IncidentDetail"];
type R = D["remediations"][number];

const ADDRESS = /https?:\/\/[^\s<>"']+/;
/** The first http(s) address of a result: where the pull request is. */
const pullRequest = (r: R) => safeHref(ADDRESS.exec(r.result ?? "")?.[0]);

// On a phone the pane comes after the page, so the thread is also at the end of the block.
const phoneThread = (d: D) => d.slack && <span className="nj-only-phone"><LinkButton href={slackHref(d.slack)} kind="quiet" icon="thread">Slack thread</LinkButton></span>;

/** The block of what asks or is under way, as the words of `Block`; null when the page has none (the incident is over, or nothing is being done). */
export function blockOf(q: UseQueryResult<D>, now: Date, admin: boolean, following: string | null, unchecked: boolean, ask: (kind: Decision, id: number) => void): BlockProps | null {
  const d = q.data;
  if (!d || d.resolved_at) return null;
  const v = progressView(d.progress, now);
  const last = d.remediations.at(-1);
  // The window ended by this clock and no read has said what became of the fix: no buttons, and nothing is claimed.
  if (last && closing(d, last, now)) return { kind: "working", title: "The approval window has passed", what: describeFix(last).what, why: following ?? "Reading the incident again." };
  if (v.kind === "needs") {
    const open = d.remediations.findLast((r) => r.status === "proposed");
    const thread = d.slack && <LinkButton href={slackHref(d.slack)} kind="primary" icon="thread">Decide in Slack</LinkButton>;
    // An admin decides here; with no proposal still open to decide on, the thread is the way. Everybody else is told why not.
    const actions = admin && open && following ? <p>{following}</p> : admin && open ? (
      <>
        <Button onClick={() => ask("reject", open.id)}>Reject</Button>
        <Button kind="primary" onClick={() => ask("approve", open.id)}>Approve</Button>
        {phoneThread(d)}
      </>
    ) : admin ? thread : <div className="nj-top">{thread}<p className="nj-dim">Only an admin can decide here.</p></div>;
    return decisionBlock({ row: d, detail: q, now, actions });
  }
  // The write is done and its check is not stored yet: the page says so for a moment instead of dropping the block.
  if (last && unchecked && v.kind === "none") {
    if (isPullRequest(last)) {
      const pr = pullRequest(last);
      return { kind: "working", title: "Pull request opened", what: describeFix(last).what, actions: <>{pr && <LinkButton href={pr}>Open the pull request</LinkButton>}{phoneThread(d)}</> };
    }
    return queued(last)
      ? { kind: "working", title: QUEUED, what: describeFix(last).what, why: HOST_REPORTS, actions: phoneThread(d) }
      : { kind: "working", title: "The fix ran", meta: checkless(last) ? undefined : "Waiting for the check", what: describeFix(last).what, actions: phoneThread(d) };
  }
  if (!last || (v.kind !== "working" && v.kind !== "failed" && v.kind !== "held")) return null;
  const fix = describeFix(last);
  const c = checkView(last, now);
  const detail = last.check?.detail ?? last.result ?? undefined;
  const what = fix.what;
  const thread = d.slack && <LinkButton href={slackHref(d.slack)} icon="thread">Open the Slack thread</LinkButton>;
  if (v.kind === "failed") return { kind: "failed", title: troubleOf(last) ?? "The fix did not hold", what, why: swept(last) ? whyUnknown(last) : detail, actions: thread };
  if (v.kind === "held") return { kind: "held", title: "The fix held", what, why: detail, actions: phoneThread(d) };
  if (d.progress.stage === "applying") return { kind: "working", title: "Applying the fix", what, actions: phoneThread(d) };
  if (c.kind === "awaiting") {
    const pr = pullRequest(last);
    return {
      kind: "working", title: "Pull request to merge", what, why: "The check starts once the change is merged and applied.",
      actions: <>{pr && <LinkButton href={pr}>Open the pull request</LinkButton>}{phoneThread(d)}</>,
    };
  }
  const meta = c.kind === "checking" ? timeLeft(c.waitMs, c.overdue) || undefined : undefined;
  return { kind: "working", title: "Checking the fix", meta, what, why: "The agent looks again when the time is up and writes the result in the thread.", actions: phoneThread(d) };
}

/** Always the same element: a block that goes from asking to under way to done changes its colours (parts.css) instead of being replaced. */
export function IncidentBlock({ block }: { block: BlockProps | null }): ReactNode {
  return block && <Block {...block} />;
}
