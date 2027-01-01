import { ymd } from "../../lib/day";
import { parseFilters, Q_MAX, VERDICTS } from "./filters";
import type { Filters } from "./filters";

export type Suggestion = { label: string; note?: string; patch: Partial<Filters> };
export type Chip = { key: string; label: string; clear: Partial<Filters> };

const back = (now: Date, days: number) => ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - days));

/** "Dec 9", and the year when it is not this one. */
function dayLabel(day: string, now: Date): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const text = new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return y === now.getFullYear() ? text : `${text}, ${y}`;
}

const days = (f: Filters, now: Date): Chip | null => {
  const [a, b] = [f.from && dayLabel(f.from, now), f.to && dayLabel(f.to, now)];
  if (a && b) return { key: "day", label: f.from === f.to ? a : `${a} to ${b}`, clear: { from: null, to: null } };
  return a ? { key: "day", label: `since ${a}`, clear: { from: null } } : b ? { key: "day", label: `until ${b}`, clear: { to: null } } : null;
};

export type Cause = { id: number; label: string };
const label = (id: number, causes: Cause[]) => { const c = causes.find((x) => x.id === id); return c ? `cause: ${c.label}` : `Cause #${id}`; };

/** One chip for each active filter, in the order of the address. The state and the page are not filters of the field. */
export function chipsOf(f: Filters, now: Date, causes: Cause[] = []): Chip[] {
  const text = (key: "alertname" | "namespace" | "severity" | "verdict" | "cluster", name: string): Chip | null =>
    f[key] ? { key, label: `${name}: ${f[key]}`, clear: { [key]: null } } : null;
  return [
    days(f, now), text("alertname", "alert"), text("namespace", "namespace"), text("severity", "severity"), text("verdict", "verdict"), text("cluster", "cluster"),
    // The address holds the number; the label is a row's, and until one is at hand the chip says the number.
    f.cause ? { key: "cause", label: label(f.cause, causes), clear: { cause: null } } : null,
    f.q ? { key: "q", label: `contains “${f.q}”`, clear: { q: null } } : null,
  ].filter((c): c is Chip => c !== null);
}

/** The filters after taking a suggestion: back on page 1, and a range that would end before it starts loses its other end. */
export function take(f: Filters, patch: Partial<Filters>): Filters {
  const next = { ...f, ...patch, page: 1 };
  if (patch.from && !patch.to && next.to && patch.from > next.to) next.to = null;
  if (patch.to && !patch.from && next.from && next.from > patch.to) next.from = null;
  return next;
}

const SEVERITIES = ["critical", "high", "warning", "medium", "low", "info", "unknown"];
const VERDICT_WORDS: Record<(typeof VERDICTS)[number], { label: string; words: string[] } | undefined> = {
  worse: { label: "A fix that made it worse", words: ["worse", "made it worse", "a fix that made it worse"] },
  recovered: { label: "A fix that held", words: ["held", "recovered", "a fix that held"] },
  unchanged: { label: "A fix that did not hold", words: ["did not hold", "unchanged", "a fix that did not hold"] },
  inconclusive: undefined,
};
const named = (now: Date): Suggestion[] => {
  const [today, yesterday] = [back(now, 0), back(now, 1)];
  return [
    { label: "Today", patch: { from: today, to: today } }, { label: "Yesterday", patch: { from: yesterday, to: yesterday } },
    { label: "Last 7 days", patch: { from: back(now, 6), to: null } }, { label: "Last 30 days", patch: { from: back(now, 29), to: null } },
  ];
};

const begins = (word: string, typed: string, min: number) => typed.length >= min && word.startsWith(typed);

function recognised(text: string, now: Date, clusters: string[]): Suggestion[] {
  const t = text.toLowerCase();
  const out: Suggestion[] = [];
  for (const s of SEVERITIES) if (begins(s, t, 2)) out.push({ label: `Severity is ${s}`, patch: { severity: s } });
  for (const [verdict, v] of Object.entries(VERDICT_WORDS)) {
    if (v && v.words.some((w) => begins(w, t, 3))) out.push({ label: v.label, patch: { verdict: verdict as Filters["verdict"] } });
  }
  for (const c of clusters) if (begins(c, t, 2)) out.push({ label: `Cluster is ${c}`, patch: { cluster: c } });
  const day = parseFilters(new URLSearchParams({ from: text })).from;
  if (day) {
    const l = dayLabel(day, now);
    out.push({ label: `On ${l}`, patch: { from: day, to: day } }, { label: `Since ${l}`, patch: { from: day } }, { label: `Until ${l}`, patch: { to: day } });
  }
  for (const n of named(now)) if (begins(n.label.toLowerCase(), t, 2)) out.push(n);
  return out;
}

/** What the text typed in the filter field can mean: what it names first, then the words it can be searched as. */
export function suggest(text: string, now: Date, clusters: string[], causes: Cause[] = []): Suggestion[] {
  const typed = text.trim().slice(0, Q_MAX);
  if (!typed) {
    const [today, , week] = named(now) as [Suggestion, Suggestion, Suggestion];
    return [{ label: "Severity is critical", patch: { severity: "critical" } }, today, week, { label: "A fix that made it worse", patch: { verdict: "worse" } }];
  }
  return [
    ...recognised(typed, now, clusters),
    { label: `Contains “${typed}”`, note: "in the alert, the namespace or the analysis", patch: { q: typed } },
    ...(/^[a-z0-9][a-z0-9-]*$/.test(typed) ? [{ label: `Namespace is ${typed}`, patch: { namespace: typed } }] : []),
    ...(/\s/.test(typed) ? [] : [{ label: `Alert is ${typed}`, patch: { alertname: typed } }]),
    // After the free text: Enter on a word that is part of some label must still search.
    ...causes.filter((c) => c.label.toLowerCase().includes(typed.toLowerCase())).map((c) => ({ label: `Cause is ${c.label}`, patch: { cause: c.id } })),
  ];
}
