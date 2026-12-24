import { fmtDay } from "../../lib/format";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const IN_WORDS = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
const WITH_YEAR = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const pad = (n: number) => String(n).padStart(2, "0");

// A digest's day is a calendar day, the same in every zone (see fmtDay): only "today" is the reader's own.
const isDay = (day: string) => DAY.test(day) && Number.isFinite(Date.parse(`${day}T00:00:00Z`)) && new Date(`${day}T00:00:00Z`).toISOString().startsWith(day);
const localDay = (now: Date) => `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
const before = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

/** "Today", "Yesterday", else "Mon 21 Dec" (with the year when it is not this one); a day that is no date is returned as it came. */
export function dayName(day: string, now: Date): string {
  const today = localDay(now);
  if (day === today) return "Today";
  if (day === before(today)) return "Yesterday";
  const s = fmtDay(day);
  return day.startsWith(`${now.getFullYear()}-`) ? s.replace(/ \d{4}$/, "") : s;
}

/** "Tuesday, December 22", with the year when it is not this one. */
export function dayInWords(day: string, now: Date): string {
  if (!isDay(day)) return day;
  const t = Date.parse(`${day}T00:00:00Z`);
  return (day.startsWith(`${now.getFullYear()}-`) ? IN_WORDS : WITH_YEAR).format(t);
}

/** The day an address names (`#digest-2026-12-21`), or null. */
export function dayOfHash(hash: string): string | null {
  let h = hash.slice(1);
  try { h = decodeURIComponent(h); } catch { /* the raw text is the best guess */ }
  const m = /^digest-(\d{4}-\d{2}-\d{2})$/.exec(h);
  return m ? m[1]! : null;
}

/** The first two parts of a day's line ("2 of 3 hosts need a look · nothing firing"); a line of fewer parts is whole. */
export const gist = (line: string): string => line.split(" · ").slice(0, 2).join(" · ");
