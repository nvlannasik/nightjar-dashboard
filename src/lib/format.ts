import { dayNo } from "./day";
// Ported from the TS dashboard's html.ts and parts.ts. Dates arrive as ISO strings.
type Iso = string | null | undefined;
const MISSING = "—";

const parse = (iso: Iso): Date | null => {
  if (!iso) return null;
  const t = new Date(iso);
  return Number.isFinite(t.getTime()) ? t : null;
};

// Deliberately not Intl.DateTimeFormat: these stamps are read next to kubectl, Prometheus and
// Loki output, all UTC. The trailing Z is the point: a bare "09:14" read from WIB is seven
// hours out and says nothing about it.
export function fmtDate(iso: Iso): string {
  const t = parse(iso);
  if (!t) return MISSING;
  const s = t.toISOString();
  return `${s.slice(0, 10)} ${s.slice(11, 16)}Z`;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

// The largest unit that still says something, up to 30 days, where "47d ago" turns into
// arithmetic and the date is shorter and exact. No weeks: "13d" to "2w" is a rounding a reader
// has to start trusting. `<When>` keeps the exact instant in datetime= and title=.
export function fmtAgo(iso: Iso, now: Date): string {
  const t = parse(iso);
  if (!t) return MISSING;
  // Clamped at zero: the browser's clock and Postgres's are two clocks, and skew would print
  // a negative age on the newest row, the one read first.
  const delta = Math.max(0, now.getTime() - t.getTime());
  if (delta < MINUTE) return "just now";
  if (delta < HOUR) return `${Math.floor(delta / MINUTE)}m ago`;
  if (delta < DAY) return `${Math.floor(delta / HOUR)}h ago`;
  if (delta < 30 * DAY) return `${Math.floor(delta / DAY)}d ago`;
  return t.toISOString().slice(0, 10);
}

const pad2 = (n: number) => String(n).padStart(2, "0");

/**
 * A moment written out in the reader's own zone and calendar: "Today, 08:12", "Yesterday, 08:12", "Dec 21, 08:12",
 * and the year when it is another one. `<At>` keeps the exact UTC stamp in its title.
 */
export function fmtWhen(iso: Iso, now: Date): string {
  const t = parse(iso);
  if (!t) return MISSING;
  const clock = `${pad2(t.getHours())}:${pad2(t.getMinutes())}`;
  const back = dayNo(now) - dayNo(t);
  if (back === 0) return `Today, ${clock}`;
  if (back === 1) return `Yesterday, ${clock}`;
  const year = t.getFullYear() === now.getFullYear() ? "" : `, ${t.getFullYear()}`;
  return `${t.toLocaleDateString("en-US", { month: "short", day: "numeric" })}${year}, ${clock}`;
}

/** `fmtWhen` in the middle of a sentence: "today at 08:12", "yesterday at 08:12", "Dec 21 at 08:12". */
export function fmtWhenIn(iso: Iso, now: Date): string {
  const s = fmtWhen(iso, now);
  const i = s.lastIndexOf(", ");
  if (i < 0) return s;
  const day = s.slice(0, i);
  return `${day === "Today" || day === "Yesterday" ? day.toLowerCase() : day} at ${s.slice(i + 2)}`;
}

// At most two units: the third is below the precision anything here is measured to. null is not
// zero: a mean over nothing is "nothing resolved", not an instant.
export function fmtDuration(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms) || ms < 0) return MISSING;
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return m % 60 ? `${h}h ${m % 60}m` : `${h}h`;
  const d = Math.floor(h / 24);
  return h % 24 ? `${d}d ${h % 24}h` : `${d}d`;
}

/** A call's latency: `420ms`, `4.1s`, `1m 34s` (fmtDuration would print 420ms as `0s`). */
export function fmtLatency(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms) || ms < 0) return MISSING;
  // Decide the unit from the ROUNDED figure: 999.6 is "1.0s", and 59.96 s is "1m 0s", not "60.0s".
  if (Math.round(ms) < 1000) return `${Math.round(ms)}ms`;
  const tenths = Math.round(ms / 100) / 10;
  if (tenths < 60) return `${tenths.toFixed(1)}s`;
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}m ${s % 60}s`;
}

export const fmtInt = (n: number): string => n.toLocaleString("en-US");

/** The open count as it is shown: the API caps it, and a rail badge has room for three digits. */
export const fmtOpen = ({ count, capped }: { count: number; capped: boolean }): string => (capped ? "999+" : fmtInt(count));

const UNITS: [number, string][] = [[1e3, "k"], [1e6, "M"], [1e9, "B"], [1e12, "T"]];

// Three significant figures and a unit, for a headline figure only; the exact count sits beside
// it through fmtInt. The unit is picked AFTER rounding: 999,950 is "1M", not "1000k".
export function fmtCompact(n: number): string {
  if (!Number.isFinite(n)) return MISSING;
  if (Math.round(Math.abs(n)) < 10_000) return fmtInt(Math.round(n));
  for (const [i, [size, suffix]] of UNITS.entries()) {
    const v = Math.abs(n) / size;
    const shown = Number(v.toFixed(v >= 100 ? 0 : v >= 10 ? 1 : 2));
    if (shown < 1000 || i === UNITS.length - 1) return (n < 0 ? "-" : "") + shown + suffix;
  }
  return fmtInt(n);
}

/** Under a cent is "<$0.01", never a rounded "$0.00" that reads as free. */
export const fmtUsd = (n: number): string => !Number.isFinite(n) ? MISSING : (n > 0 && n < 0.005 ? "<$0.01" : `$${n.toFixed(2)}`);

// "2026-12-22" is a calendar date, not an instant: read in UTC it is the same day for every
// reader, and in the reader's zone the evening before would be a different one.
const CAL_DAY = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
/** `2026-12-22` as `Tue 22 Dec 2026`; text that is not a date is returned as it came. */
export function fmtDay(day: string): string {
  const t = /^\d{4}-\d{2}-\d{2}$/.test(day) ? Date.parse(`${day}T00:00:00Z`) : NaN;
  // Date.parse rolls 2026-02-31 over to 3 Mar: only a day that survives the round trip is one.
  return Number.isFinite(t) && new Date(t).toISOString().startsWith(day) ? CAL_DAY.format(t).replace(",", "") : day;
}

/** `2026-12-22` as `Dec 22` (a calendar day, the same for every reader); text that is not a date is returned as it came. */
export const fmtDayShort = (day: string): string => (fmtDay(day) === day ? day : new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }));

/** How long, in the largest unit that still says something: "12 seconds", "1 minute", "3 hours", "2 days". */
export function fmtElapsed(ms: number): string {
  const s = Math.floor(Math.max(0, ms) / 1000);
  const [n, unit] = s < 60 ? [s, "second"] : s < 3600 ? [Math.floor(s / 60), "minute"] : s < 86_400 ? [Math.floor(s / 3600), "hour"] : [Math.floor(s / 86_400), "day"];
  return `${n} ${unit}${n === 1 ? "" : "s"}`;
}

/** A backend that was called and reported no tokens at all: its zeros are "not reported", not "none used". */
export const unreported = (l: { calls: number; input: number; output: number; cache_read: number; cache_creation: number }): boolean =>
  l.calls > 0 && l.input + l.output + l.cache_read + l.cache_creation === 0;
