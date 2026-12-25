import type { ReactNode } from "react";
import type { components } from "../../api/schema";
import { dayNo } from "../../lib/day";
import { fmtElapsed, fmtWhen } from "../../lib/format";

type Action = components["schemas"]["HostAction"];
export type Done = { at: string | null; time: string; kind: "alert" | "agent"; title: ReactNode; text?: ReactNode };

const parse = (iso: string | null): Date | null => {
  const d = iso ? new Date(iso) : null;
  return d && Number.isFinite(d.getTime()) ? d : null;
};
/** The short day of the list: "Today", "Dec 21", with the year when it is another one. */
export function dayWord(iso: string | null, now: Date): string {
  const d = parse(iso);
  if (!d) return "—";
  if (dayNo(d) === dayNo(now)) return "Today";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(d.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }) });
}

const name = (unit: string) => <span translate="no">{unit}</span>;

/** What was asked of the host agent, in the order the record has it: the words follow the status, and a status this page does not know is said as it came. */
export function actionDone(a: Action, now: Date): Done {
  const what: ReactNode = a.action === "restart" ? <>restart {name(a.unit)}</> : a.action === "journal" ? <>reading the journal of {name(a.unit)}</> : <>{a.action} {name(a.unit)}</>;
  const when = a.finished_at ? ` Finished ${fmtWhen(a.finished_at, now)}.` : "";
  const base = { at: a.created_at, time: dayWord(a.created_at, now) };
  switch (a.status) {
    case "succeeded": return { ...base, kind: "agent", title: a.action === "restart" ? <>Restarted {name(a.unit)}</> : a.action === "journal" ? <>Read the journal of {name(a.unit)}</> : <>Did {what}</>, text: when.trim() || undefined };
    case "failed": return { ...base, kind: "alert", title: <>Could not do the {what}</>, text: `It failed${a.exit_code === null ? "" : `, exit code ${a.exit_code}`}.${when}` };
    case "refused": return { ...base, kind: "alert", title: <>The host agent refused the {what}</> };
    case "expired": return { ...base, kind: "alert", title: <>The {what} was not picked up in time</> };
    case "pending": return { ...base, kind: "agent", title: <>The {what} waits for the host agent</> };
    case "claimed": return { ...base, kind: "agent", title: <>The host agent took the {what}</> };
    default: return { ...base, kind: "agent", title: <>The {what}</>, text: `Status: ${a.status}.` };
  }
}

const GAP = /^(\S+) → (\S+) \((\d+) min\)$/;
/** A silence of the week, as the history says it ("<from> → <to> (660 min)"); one that does not read that way is kept as written. */
export function gapDone(g: string, now: Date): Done {
  const m = GAP.exec(g);
  const [from, to] = m ? [parse(m[1]!), parse(m[2]!)] : [null, null];
  if (!m || !from || !to) return { at: null, time: "—", kind: "alert", title: "A silence", text: g };
  return {
    at: to.toISOString(), time: dayWord(to.toISOString(), now), kind: "alert", title: `No report for ${fmtElapsed(Number(m[3]) * 60_000)}`,
    text: `Nothing was heard from it between ${fmtWhen(from.toISOString(), now)} and ${fmtWhen(to.toISOString(), now)}.`,
  };
}

/** A silence that has not ended: the host's last snapshot is stale, and `age_seconds` is how long ago it was. It is its own, open event. */
export function silenceNow(ageSeconds: number, read: number, now: Date): Done {
  const since = new Date(read - ageSeconds * 1000).toISOString();
  return {
    at: since, time: dayWord(since, now), kind: "alert", title: `Silent for ${fmtElapsed(ageSeconds * 1000)}`,
    text: `Nothing has been heard from it since ${fmtWhen(since, now)}, and the silence is not over.`,
  };
}

/** What an empty list of events says: only what was read (the actions are the last 30 of every host, the silences are the week's history). */
export function nothingHere(actionsRead: boolean, historyRead: boolean): string {
  if (!actionsRead && !historyRead) return "The actions and the silences of this host could not be read.";
  const a = actionsRead ? "Nothing was done here among the recent actions" : "The recent actions could not be read";
  const g = historyRead ? "no silence was recorded this week" : "its silences could not be read";
  return `${a}, and ${g}.`;
}

/** Restarts and silences in one list, the newest first; what has no readable time goes last. */
export function doneOf(actions: Action[], gaps: string[], now: Date, open: Done[] = []): Done[] {
  const all = [...open, ...actions.map((a) => actionDone(a, now)), ...gaps.map((g) => gapDone(g, now))];
  const t = (d: Done) => (d.at ? Date.parse(d.at) : -Infinity);
  return all.map((d, i) => ({ d, i })).sort((a, b) => t(b.d) - t(a.d) || a.i - b.i).map((x) => x.d);
}
