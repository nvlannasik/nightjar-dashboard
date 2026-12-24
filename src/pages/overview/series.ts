import type { Range } from "../../api/queries";

export type RangeKey = NonNullable<Range>;
export const RANGES: RangeKey[] = ["24h", "7d", "30d"];
export const DEFAULT_RANGE: RangeKey = "30d";
// A control says "7d" to keep the row narrow; a heading says "7 days" because it is prose.
export const WINDOW_LABEL: Record<RangeKey, string> = { "24h": "24 hours", "7d": "7 days", "30d": "30 days" };

// An unrecognised value falls back rather than failing: a stale bookmark should still show the page.
export const parseRange = (v: string | null): RangeKey => RANGES.find((r) => r === v?.trim().toLowerCase()) ?? DEFAULT_RANGE;

const pad = (n: number) => String(n).padStart(2, "0");
const MONTH = new Intl.DateTimeFormat("en-US", { month: "short" });

/**
 * The series is asked for in the reader's zone: a day bucket's `at` is the instant THEIR day begins, so the
 * label reads it there ("Dec 9"), and an hour is their hour, with its minutes where the zone has them (Kolkata: 14:30).
 */
export function bucketLabel(at: string, bucket: "hour" | "day"): string {
  const d = new Date(at);
  if (!Number.isFinite(d.getTime())) return "—";
  return bucket === "hour" ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : `${MONTH.format(d)} ${d.getDate()}`;
}
