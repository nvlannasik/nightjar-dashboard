import type { components } from "../../api/schema";
import { analysisKind, ratedConfidence } from "../../text/analysis";
import { sameDay } from "../../lib/day";
import { fmtDuration } from "../../lib/format";
import type { Step } from "../../lib/progress";
import { whoText } from "../../ui/who";

type D = components["schemas"]["IncidentDetail"];
type R = D["remediations"][number];
export type WayStep = { step: Step; title: string; note: string };

/**
 * What a remediation's check says, in one place: the way's steps, the block and the fixes read it, so they cannot tell
 * two stories. A check that has not concluded has no verdict, and nothing here gives it a tone.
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

/**
 * When the incident began. `fired_at` is when the alert started; `created_at` is only when the agent stored the
 * incident, usually minutes (sometimes hours) later. Every duration and the first step use the first when there is
 * one, and say "recorded" when they fall back to the second.
 */
export function startOf(d: { fired_at: string | null; created_at: string }): { at: string; fired: boolean } {
  return d.fired_at ? { at: d.fired_at, fired: true } : { at: d.created_at, fired: false };
}

const pad = (n: number) => String(n).padStart(2, "0");
const parse = (at: string | null | undefined): Date | null => {
  const t = at ? new Date(at) : null;
  return t && Number.isFinite(t.getTime()) ? t : null;
};

/** The day, in the reader's zone: "Dec 23", with the year when it is not the one of `own`. */
export function dayOf(at: Date, own: Date): string {
  const year = at.getFullYear() === own.getFullYear() ? "" : `, ${at.getFullYear()}`;
  return `${at.toLocaleDateString("en-US", { month: "short", day: "numeric" })}${year}`;
}

/** A moment in the reader's zone: "08:26" on the incident's own day (`own`), else "Dec 23, 08:26". Empty when it cannot be read. */
export function clockOf(at: string | null | undefined, own: string): string {
  const t = parse(at);
  const o = parse(own);
  if (!t) return "";
  const clock = `${pad(t.getHours())}:${pad(t.getMinutes())}`;
  return o && !sameDay(t, o) ? `${dayOf(t, o)}, ${clock}` : clock;
}

/** How long a proposal can be answered (the agent's ApprovalWindow). */
export const APPROVAL_WINDOW_MS = 15 * 60_000;

/** A proposal nobody answered: the agent closes it as rejected, with nobody's name, once its window has passed. */
export const lapsed = (r: R): boolean => r.status === "rejected" && !r.approved_by;

/** A fix whose end nobody saw (cut by a restart of the agent, or no answer in time): it stores `failed` and a result that begins so. Nobody knows what ran. */
export const swept = (r: R): boolean => r.status === "failed" && /^outcome unknown/i.test(r.result ?? "");
export const OUTCOME_UNKNOWN = "Outcome unknown";
/** What the agent stored after "outcome unknown — ": a restart cut it, or no answer came in time. Said as it was stored, as a sentence. */
export function whyUnknown(r: R): string {
  let why = (r.result ?? "").replace(/^outcome unknown\s*(?:—|-)?\s*/i, "");
  // A loop, not a regex: text from the agent, and `[.;:,\s]+$` backtracks on a long run of them.
  let end = why.length;
  while (end > 0 && /[.;:,\s]/.test(why[end - 1]!)) end--;
  why = why.slice(0, end).trimStart();
  return why ? `${why[0]!.toUpperCase()}${why.slice(1)}.` : "Nobody knows what ran. Check the target.";
}

/** What a fix that needs a look says, in the precise word; null for a fix that does not. */
export function troubleOf(r: R): string | null {
  if (r.status === "failed") return swept(r) ? OUTCOME_UNKNOWN : "The fix failed";
  const v = r.check?.verdict;
  return v === "worse" ? "The fix made it worse" : v === "unchanged" ? "The fix did not hold" : null;
}

/** Fixes the agent never checks (its `noPodTarget`: no pods are left to measure): their way and block say nothing about a check. */
export const checkless = (r: R): boolean => /^k8s_(cordon|uncordon|drain|delete_orphan)$/.test(r.action);

/** `vm_restart_service` is `succeeded` once it is queued: the host's answer goes to the Slack thread, never to the row. */
export const queued = (r: R): boolean => r.action === "vm_restart_service" && r.status === "succeeded";
export const QUEUED = "The restart was queued";
export const HOST_REPORTS = "The host reports in the Slack thread.";

/** The last read says the last fix waits (stage `needs_you`, still proposed). */
const open = (d: D, r: R): boolean => r.status === "proposed" && d.remediations.at(-1)?.id === r.id && d.progress.stage === "needs_you";
const until = (d: D): number => (d.progress.until ? Date.parse(d.progress.until) : NaN);

/** The proposal that waits for a yes: the last fix, still proposed, inside its window. Past it nobody can say yes. */
export const waitsFor = (d: D, r: R, now: Date): boolean => open(d, r) && until(d) > now.getTime();

/**
 * The window ended by this clock but the last read still says `needs_you`: a colleague may have decided in the last
 * minute, so nothing is claimed about the fix until a read says. Past the window, a read that still says `proposed` has
 * stage `no_fix`: that one is proof, and the fix is expired.
 */
export const closing = (d: D, r: R, now: Date): boolean => open(d, r) && !(until(d) > now.getTime());

/** A proposal whose incident was resolved inside its window: nobody was needed any more. */
export const unneeded = (d: D, r: R): boolean => !!d.resolved_at && Date.parse(d.resolved_at) < Date.parse(r.created_at) + APPROVAL_WINDOW_MS;

export const timeLeft = (ms: number | null, overdue: boolean) =>
  overdue ? "overdue" : ms === null ? "" : ms < 60_000 ? "under a minute left" : `${Math.ceil(ms / 60_000)} min left`;

/**
 * One fix as a step of the way: its state in words and the note under it. `one`: the only fix ("The fix"), else it is
 * "Fix 2". The same words stand in the list of fixes.
 */
export function fixView(d: D, r: R, now: Date, one: boolean, n: number, waiting = false): WayStep & { kind: string } {
  const own = startOf(d).at;
  const S = one ? "The fix" : `Fix ${n}`;
  const v = checkView(r, now);
  const at = (x: string | null | undefined) => clockOf(x, own);
  const out = (kind: string, step: Step, title: string, note = "") => ({ kind, step, title, note });
  if (r.status === "proposed" || lapsed(r)) {
    if (waitsFor(d, r, now)) return out("waits", "needs", `${S} waits for you`, `since ${at(r.created_at)}`);
    // The incident was resolved inside the window: nobody was needed any more.
    if (closing(d, r, now)) return out("closing", "working", "The approval window has passed", "Reading the incident again.");
    return unneeded(d, r) ? out("expired", "none", `${S} was not needed any more`, "the incident was resolved first") : out("expired", "none", `${S} expired`, "nobody approved it in time");
  }
  if (r.status === "rejected") return out("rejected", "none", `${S} was rejected`, r.approved_by ? `by ${whoText(r.approved_by)}` : "");
  if (r.status === "approved" || r.status === "executing") return out("applying", "working", one ? "Applying the fix" : `Applying fix ${n}`);
  if (swept(r)) return out("unknown", "failed", one ? OUTCOME_UNKNOWN : `Fix ${n}: outcome unknown`, whyUnknown(r));
  if (r.status === "failed") return out("failed", "failed", `${S} failed`, at(r.executed_at));
  if (r.status !== "succeeded") return out("other", "none", `${S} ${r.status}`);
  const when = at(v.kind === "verdict" ? v.checkedAt ?? r.executed_at : r.executed_at);
  if (v.kind === "verdict") {
    if (v.verdict === "recovered") return out("held", "held", `${S} held`, when);
    if (v.verdict === "unchanged") return out("unchanged", "failed", `${S} did not hold`, when);
    if (v.verdict === "worse") return out("worse", "failed", `${S} made it worse`, when);
  }
  if (v.kind === "checking") return out("checking", "working", one ? "Checking the fix" : `Checking fix ${n}`, timeLeft(v.waitMs, v.overdue));
  if (v.kind === "awaiting") return out("pr", "working", "Pull request to merge");
  // A pull request is not a change in the cluster until it is merged: its check ends `expired` when it never was.
  if (v.kind === "expired") return out("unmerged", "none", "The change was never applied", v.detail ?? "");
  if (v.kind === "none" && r.params?.gitops === true) return out("opened", "done", "Pull request opened", at(r.executed_at));
  if (queued(r)) return out("queued", "done", QUEUED, "the host reports in the Slack thread");
  return out("applied", "done", `${S} was applied`, v.kind !== "none" ? "no verdict" : checkless(r) ? "" : waiting ? "waiting for the check" : "not checked");
}

/**
 * The incident's way, read off what was recorded: fired, cause found, one step per fix (oldest first), the check still
 * to come while a fix waits or is applied, resolved. At most six steps: the oldest fixes become one.
 */
export function wayOf(d: D, now: Date, waiting = false): WayStep[] {
  const start = startOf(d);
  const from = Date.parse(start.at);
  const at = (x: string | null | undefined) => clockOf(x, start.at);
  const fired: WayStep = { step: "done", title: start.fired ? "Fired" : "Recorded", note: at(start.at) };
  const end: WayStep = d.resolved_at
    ? { step: "done", title: "Resolved", note: [at(d.resolved_at), `after ${fmtDuration(Date.parse(d.resolved_at) - from)}`].filter((s) => s !== "after —").join(", ") }
    : { step: "todo", title: "Resolved", note: "" };
  const analysed = d.rca.trim() !== "";
  // A merged alert was handled inside another incident: it has no way of its own to tell. (The agent stores a line of its own as its
  // analysis, "Merged into the incident in this thread", so the parent alone decides.)
  if (d.parent_id !== null) return [fired, { step: "done", title: `Merged into #${d.parent_id}`, note: "" }, end];

  const kind = analysisKind(d.rca);
  const rated = ratedConfidence(d.confidence);
  const cause: WayStep = !analysed ? { step: "none", title: "No answer", note: "" }
    : kind === "unfinished" ? { step: "none", title: "No cause found", note: `${at(d.created_at)}, the investigation did not finish` }
    : { step: "done", title: kind === "found" ? "Cause found" : "Analysis posted", note: [at(d.created_at), rated ? `${rated} confidence` : ""].filter(Boolean).join(", ") };
  const rs = [...d.remediations].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id - b.id);
  const fixes = rs.map((r, i) => fixView(d, r, now, rs.length === 1, i + 1, waiting && i === rs.length - 1));
  const last = fixes.at(-1);
  const tail: WayStep[] = last && (last.kind === "waits" || last.kind === "applying") ? [{ step: "todo", title: "Checked", note: "" }] : [];
  const none: WayStep[] = last ? [] : [{ step: "none", title: "No fix proposed", note: "" }];
  const fold = Math.max(0, fixes.length + 3 + tail.length + none.length - 5);
  const shown: WayStep[] = fold < 2 ? fixes : [
    { step: fixes.slice(0, fold).some((f) => f.step === "failed") ? "failed" : "none", title: `${fold} earlier fixes`, note: "" },
    ...fixes.slice(fold),
  ];
  return [fired, cause, ...none, ...shown, ...tail, end].map(({ step, title, note }) => ({ step, title, note }));
}
