import type { components } from "../../api/schema";
import { fmtAgo, fmtDate, fmtDuration } from "../../lib/format";
import { tone } from "../../ui/tone";

export type Step = { label: string; state: "done" | "wait" | "warn" | "none"; value: string; sub: string };

/**
 * The incident's life as five steps read off what was recorded: fired, remediated, verified,
 * confirmed by a human, resolved. Every step states its value in words; the dot only repeats it.
 */
export function lifecycle(d: components["schemas"]["IncidentDetail"], now: Date): Step[] {
  const rs = d.remediations;
  const ran = rs.filter((r) => r.executed_at);
  const last = ran.at(-1) ?? rs.at(-1);
  const verdict = rs.findLast((r) => r.check?.verdict);
  const checking = rs.find((r) => r.check && !r.check.verdict && r.check.status !== "abandoned" && r.check.status !== "done");
  const reply = d.feedback.at(-1);
  const since = (iso: string) => Date.parse(iso);
  return [
    { label: "Fired", state: "done", value: fmtAgo(d.created_at, now), sub: fmtDate(d.created_at) },
    !last
      ? { label: "Remediation", state: "none", value: "None proposed", sub: "the RCA is the whole answer" }
      : last.executed_at
        ? { label: "Remediation", state: last.status === "failed" ? "warn" : "done", value: last.action, sub: `${last.status} · ${fmtAgo(last.executed_at, now)}` }
        : { label: "Remediation", state: "wait", value: last.action, sub: `${last.status} — not applied` },
    verdict
      // Only `recovered` is good news; an unknown word is not.
      ? { label: "Verified", state: tone(verdict.check!.verdict) === "ok" ? "done" : "warn", value: verdict.check!.verdict!, sub: verdict.check!.checked_at ? fmtAgo(verdict.check!.checked_at, now) : "" }
      : checking
        ? { label: "Verified", state: "wait", value: "Checking", sub: "the cluster is being re-read" }
        : { label: "Verified", state: "none", value: ran.length ? "No verdict" : "Nothing to verify", sub: ran.length ? "no check concluded" : "no change was applied" },
    reply
      ? { label: "On-call", state: "done", value: reply.outcome ?? "replied", sub: fmtAgo(reply.created_at, now) }
      : { label: "On-call", state: "none", value: "No reply yet", sub: "reply in the Slack thread" },
    d.resolved_at
      ? { label: "Resolved", state: "done", value: fmtAgo(d.resolved_at, now), sub: `after ${fmtDuration(since(d.resolved_at) - since(d.created_at))}` }
      : { label: "Resolved", state: "warn", value: "Still firing", sub: `open ${fmtDuration(now.getTime() - since(d.created_at))}` },
  ];
}
