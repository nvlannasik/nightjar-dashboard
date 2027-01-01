import type { components } from "../../api/schema";
import { sameDay } from "../../lib/day";
import { fmtDuration } from "../../lib/format";
import { analysisKind, ratedConfidence } from "../../text/analysis";
import { safeHref } from "../../lib/safeHref";
import { describeFix } from "../../lib/titles";
import { onDashboard, whoName, whoText } from "../../ui/who";
import { checkView, closing, dayOf, lapsed, queued, QUEUED, HOST_REPORTS, OUTCOME_UNKNOWN, startOf, swept, unneeded, waitsFor, whyUnknown } from "./way";

type D = components["schemas"]["IncidentDetail"];
type R = D["remediations"][number];

export type EventItem = {
  /** The instant, when it can be read. */
  at: string | null;
  /** "08:26", or "" when there is no readable time. */
  time: string;
  /** The day, written where it changes ("Dec 23"). */
  day: string | null;
  kind: "alert" | "agent" | "person" | "needs" | "held";
  title: string;
  text?: string;
  /** A commit's short sha, and where it can be read when that is an http(s) address. */
  commit?: { sha: string; url: string | null };
};

type Draft = Omit<EventItem, "time" | "day" | "at"> & { at: string | null | undefined };

const pad = (n: number) => String(n).padStart(2, "0");
const parse = (at: string | null | undefined): Date | null => {
  const t = at ? new Date(at) : null;
  return t && Number.isFinite(t.getTime()) ? t : null;
};
const sentence = (s: string) => (/[.!?]$/.test(s) ? s : `${s}.`);

const VERBS: Record<string, string> = {
  created: "was created", deployed: "was deployed", "chart-upgrade": "had its chart upgraded", "values-changed": "had its values changed", restart: "was restarted", "spec-change": "was changed",
};

function change(c: NonNullable<D["changes"]>["changes"][number]): Draft {
  // A spec change that has a revision is a rollout; every other kind shows its revision, when it has one, after its words.
  const verb = c.kind === "spec-change" && c.revision ? `rolled out revision ${c.revision}` : `${VERBS[c.kind] ?? `had a change (${c.kind})`}${c.revision ? ` (revision ${c.revision})` : ""}`;
  const fields = (c.diff ?? []).map((d) => `${d.field} ${d.from} → ${d.to}`).join("; ");
  return { at: c.at, kind: "person", title: `${c.workload} ${verb}`, text: fields || undefined };
}

function fix(d: D, r: R, now: Date, one: boolean, n: number): Draft[] {
  const S = one ? "the fix" : `fix ${n}`;
  const cap = S[0]!.toUpperCase() + S.slice(1);
  const waits = waitsFor(d, r, now);
  const who = r.approved_by ? whoName(r.approved_by) : null;
  const where = r.approved_by && onDashboard(r.approved_by) ? " on the dashboard" : "";
  const out: Draft[] = [{
    at: r.created_at, kind: waits ? "needs" : "agent", title: one ? "The agent proposed a fix" : `The agent proposed fix ${n}`,
    text: `${sentence(describeFix(r).what)}${waits ? " Waiting for approval." : ""}`,
  }];
  if (lapsed(r)) out.push({ at: undefined, kind: "agent", title: `Nobody approved ${S} in time` });
  else if (r.status === "proposed") {
    // Past the window the browser's clock alone proves nothing: until a read says, the page only says that it reads again.
    if (closing(d, r, now)) out.push({ at: undefined, kind: "agent", title: "The approval window has passed", text: "Reading the incident again." });
    else if (!waits) out.push({ at: undefined, kind: "agent", title: unneeded(d, r) ? `${cap} was not needed any more` : `Nobody approved ${S} in time` });
  } else if (r.status === "rejected") out.push({ at: r.executed_at, kind: "person", title: who ? `${who} rejected ${S}${where}` : `${cap} was rejected` });
  else {
    const ran = r.status === "succeeded";
    const text = swept(r) ? `${OUTCOME_UNKNOWN}. ${whyUnknown(r)}` : r.status === "failed" ? "It failed." : queued(r) ? `${QUEUED}. ${HOST_REPORTS}` : undefined;
    const title = who ? `${who} approved ${S}${where}` : queued(r) ? QUEUED : ran ? `${cap} was applied` : `${cap} was started`;
    out.push({ at: r.executed_at, kind: "person", title, text });
  }
  const v = checkView(r, now);
  const detail = r.check?.detail ?? undefined;
  if (v.kind === "verdict") {
    const said = { recovered: `${cap} held`, unchanged: `${cap} did not hold`, worse: `${cap} made it worse` }[v.verdict] ?? `${cap} was checked: ${v.verdict}`;
    out.push({ at: v.checkedAt, kind: v.verdict === "recovered" ? "held" : "agent", title: said, text: detail });
  } else if (v.kind === "expired") {
    out.push({ at: r.check?.checked_at, kind: "agent", title: "The change was never applied", text: detail });
  } else if (v.kind === "noverdict") {
    out.push({ at: r.check?.checked_at, kind: "agent", title: "The check ended without a verdict", text: detail });
  }
  return out;
}

/** The agent's analysis as an event: the cause, an analysis with none, or an investigation that ran out. */
function analysed(d: D, calls: number): Draft {
  const used = calls ? `${calls} model ${calls === 1 ? "call" : "calls"}` : "";
  if (analysisKind(d.rca) === "unfinished") return { at: d.created_at, kind: "agent", title: "The investigation did not finish", text: used ? `After ${used}.` : undefined };
  const rated = ratedConfidence(d.confidence);
  return {
    at: d.created_at, kind: "agent", title: analysisKind(d.rca) === "found" ? "The agent posted the cause" : "The agent posted its analysis",
    text: [rated ? `${rated[0]!.toUpperCase()}${rated.slice(1)} confidence` : "Confidence not rated", used && `after ${used}`].filter(Boolean).join(", ") + ".",
  };
}

/**
 * What happened, in the order it happened: the changes before the alert, the alert and what merged into it, the cause, each
 * fix as it was proposed, decided and checked, each reply, the end. An entry with no readable time stands where the data's
 * order puts it (after the one before it) and shows no time. The day is written where it changes.
 */
export function eventsOf(d: D, now: Date, last?: number): EventItem[] {
  const start = startOf(d);
  const calls = d.usage.reduce((a, b) => a + b.calls, 0);
  const rs = [...d.remediations].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id - b.id);
  const drafts: Draft[] = [
    ...(d.changes?.changes ?? []).map(change),
    ...(d.changes?.commits ?? []).map((c): Draft => ({
      at: c.at, kind: "person", title: c.message.split("\n")[0]!.trim() || "A commit", text: `by ${c.author}`, commit: { sha: c.sha.slice(0, 7), url: safeHref(c.url) },
    })),
    { at: start.at, kind: "alert", title: start.fired ? "The alert fired" : "The alert was recorded", text: [d.alertname, d.namespace].filter(Boolean).join(", ") },
    ...d.children.map((c): Draft => ({
      at: c.fired_at ?? c.created_at, kind: "alert", title: `${c.alertname} ${c.fired_at ? "fired" : "was recorded"} as well`, text: c.subjects.length ? c.subjects.join(", ") : undefined,
    })),
    ...(d.rca.trim() === "" || d.parent_id !== null ? [] : [analysed(d, calls)]),
    ...rs.flatMap((r, i) => fix(d, r, now, rs.length === 1, i + 1)),
    ...d.feedback.map((f): Draft => ({
      at: f.created_at, kind: "person", title: `${f.from ? whoText(f.from) : "Somebody"} replied in Slack`,
      text: [f.confirmed_root_cause && `Confirmed cause: ${sentence(f.confirmed_root_cause)}`, f.action_taken && `Action: ${sentence(f.action_taken)}`, f.outcome && `Outcome: ${sentence(f.outcome)}`].filter(Boolean).join(" ") || undefined,
    })),
    ...(d.resolved_at ? [{
      at: d.resolved_at, kind: rs.some((r) => r.check?.verdict === "recovered") ? "held" : "agent", title: "The incident was resolved", text: `After ${fmtDuration(Date.parse(d.resolved_at) - Date.parse(start.at))}.`,
    } satisfies Draft] : []),
  ];

  // An entry with no time sorts as the one before it in the data's order.
  let key = -Infinity;
  const order = drafts.map((e, i) => ({ e, i, key: (key = parse(e.at)?.getTime() ?? key) }));
  order.sort((a, b) => a.key - b.key || a.i - b.i);

  const own = new Date(start.at);
  let current = Number.isFinite(own.getTime()) ? own : null;
  const all = order.map(({ e }) => {
    const t = parse(e.at);
    let day: string | null = null;
    if (t) {
      if (current && !sameDay(t, current)) day = dayOf(t, new Date(now));
      current = t;
    }
    return { ...e, at: t ? t.toISOString() : null, time: t ? `${pad(t.getHours())}:${pad(t.getMinutes())}` : "", day };
  });
  if (last === undefined || all.length <= last) return all;
  // The newest few keep the day they belong to: the first of them writes it, whatever the entries before it said.
  const shown = all.slice(-last);
  const first = shown[0]!;
  const t = parse(first.at);
  return t && first.day === null ? [{ ...first, day: dayOf(t, new Date(now)) }, ...shown.slice(1)] : shown;
}
