import type { components } from "../../api/schema";
import { fmtAgo, fmtDate, fmtDuration } from "../../lib/format";
import { tone } from "../../ui/tone";

export type Step = { label: string; state: "done" | "wait" | "warn" | "none"; value: string; sub: string };
type D = components["schemas"]["IncidentDetail"];
type R = D["remediations"][number];

/**
 * What a remediation's check says, in one place: the table's verdict cell and the lifecycle's
 * Verified step both read it, so they cannot tell two stories. A check that has not concluded has
 * no verdict, and nothing here gives it a tone.
 */
export type CheckView =
  | { kind: "none" }
  | { kind: "verdict"; verdict: string; detail: string | null; checkedAt: string | null }
  | { kind: "awaiting" }
  | { kind: "expired"; detail: string | null }
  // Stopped without concluding: nothing is going to read it again, so it is not "checking".
  | { kind: "noverdict"; detail: string | null }
  | { kind: "checking"; overdue: boolean; waitMs: number | null };

export function checkView(r: R, now: Date): CheckView {
  const c = r.check;
  if (!c) return { kind: "none" };
  if (c.verdict) return { kind: "verdict", verdict: c.verdict, detail: c.detail, checkedAt: c.checked_at };
  if (c.status === "awaiting") return { kind: "awaiting" };
  if (c.status === "expired") return { kind: "expired", detail: c.detail };
  if (c.status === "abandoned" || c.status === "done") return { kind: "noverdict", detail: c.detail };
  // due_at is in the FUTURE: a wait is a duration, and one already past is a poller that stopped.
  // Anything that is not a positive wait (an unreadable time included) is read as overdue.
  const waitMs = c.due_at ? Date.parse(c.due_at) - now.getTime() : null;
  const overdue = waitMs !== null && !(waitMs > 0);
  return { kind: "checking", overdue, waitMs };
}

function remediation(last: R | undefined, now: Date, parentId: number | null): Step {
  // A merged alert was handled inside another incident: "None proposed" would say it was looked at alone.
  if (!last && parentId) return { label: "Remediation", state: "none", value: `Handled in #${parentId}`, sub: "merged into that incident" };
  if (!last) return { label: "Remediation", state: "none", value: "None proposed", sub: "the RCA is the whole answer" };
  if (last.status === "rejected") return { label: "Remediation", state: "none", value: last.action, sub: "rejected — not applied" };
  if (!last.executed_at) return { label: "Remediation", state: "wait", value: last.action, sub: `${last.status} — not applied` };
  // `executing` has started and not finished: a waiting step, not a completed one.
  const state = last.status === "failed" ? "warn" : last.status === "executing" ? "wait" : "done";
  return { label: "Remediation", state, value: last.action, sub: `${last.status} · ${fmtAgo(last.executed_at, now)}` };
}

function verified(last: R | undefined, now: Date): Step {
  const v = last ? checkView(last, now) : ({ kind: "none" } as const);
  const step = (state: Step["state"], value: string, sub: string): Step => ({ label: "Verified", state, value, sub });
  switch (v.kind) {
    // Only `recovered` is good news; an unknown word is not.
    case "verdict": return step(tone(v.verdict) === "ok" ? "done" : "warn", v.verdict, v.checkedAt ? fmtAgo(v.checkedAt, now) : "");
    case "awaiting": return step("wait", "Waiting for the PR", "verification starts once Flux runs the change");
    case "expired": return step("none", "Not applied", v.detail ?? "the change never ran");
    case "checking": return step("wait", "Checking", v.overdue ? "check overdue" : v.waitMs === null ? "the cluster is being re-read" : `next check in ${fmtDuration(v.waitMs)}`);
    case "noverdict": return step("none", "No verdict", "no check concluded");
    default: return last?.executed_at ? step("none", "No verdict", "no check concluded") : step("none", "Nothing to verify", "no change was applied");
  }
}

/**
 * When the incident began. `fired_at` is when the alert started; `created_at` is only when the
 * agent stored the incident, usually minutes (sometimes hours) later. Every duration and the first
 * step use the first when there is one, and say "recorded" when they fall back to the second.
 */
export function startOf(d: { fired_at: string | null; created_at: string }): { at: string; fired: boolean } {
  return d.fired_at ? { at: d.fired_at, fired: true } : { at: d.created_at, fired: false };
}

/**
 * The incident's life as five steps read off what was recorded: fired, remediated, verified,
 * confirmed by a human, resolved. Every step states its value in words; the dot only repeats it.
 * Remediation and Verified both read the SAME remediation: the last one that ran, else the last one.
 */
export function lifecycle(d: D, now: Date): Step[] {
  const last = d.remediations.findLast((r) => r.executed_at) ?? d.remediations.at(-1);
  const reply = d.feedback.at(-1);
  const start = startOf(d);
  const from = Date.parse(start.at);
  return [
    { label: start.fired ? "Fired" : "Recorded", state: "done", value: fmtAgo(start.at, now), sub: fmtDate(start.at) },
    remediation(last, now, d.parent_id),
    verified(last, now),
    reply
      ? { label: "On-call", state: "done", value: reply.outcome ?? "replied", sub: fmtAgo(reply.created_at, now) }
      : { label: "On-call", state: "none", value: "No reply yet", sub: "reply in the Slack thread" },
    d.resolved_at
      ? { label: "Resolved", state: "done", value: fmtAgo(d.resolved_at, now), sub: start.fired ? `after ${fmtDuration(Date.parse(d.resolved_at) - from)}` : `${fmtDuration(Date.parse(d.resolved_at) - from)}, recorded to resolved` }
      : { label: "Resolved", state: "warn", value: "Still firing", sub: `open ${fmtDuration(now.getTime() - from)}${start.fired ? "" : " since it was recorded"}` },
  ];
}
