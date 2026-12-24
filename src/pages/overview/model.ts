import type { components } from "../../api/schema";
import { progressView } from "../../lib/progress";

type O = components["schemas"]["Overview"];
type Point = O["series"][number];
type Row = components["schemas"]["IncidentRow"];
type Page = components["schemas"]["IncidentPage"];

const pad = (n: number) => String(n).padStart(2, "0");

/** The reader's calendar day of an instant, as the incident filter's own `from` and `to` write it. */
export const localDay = (at: string): string => {
  const d = new Date(at);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** A column leads to the list of its day (an hour's column to its day); one without incidents leads nowhere. */
export const dayLink = (p: Point): string | undefined => {
  if (p.count <= 0 || !Number.isFinite(new Date(p.at).getTime())) return undefined;
  const d = localDay(p.at);
  return `/incidents?from=${d}&to=${d}`;
};

export type Class = "critical" | "warning" | "lower";
export const CLASSES: Class[] = ["critical", "warning", "lower"];

/** One block per incident, the most severe at the foot; a count the classes do not add up to is made of plain blocks. */
export function blocksOf(p: Point): (Class | "plain")[] {
  const blocks = CLASSES.flatMap((c) => Array<Class>(Math.max(0, p[c])).fill(c));
  return [...blocks, ...Array<"plain">(Math.max(0, p.count - blocks.length)).fill("plain")];
}

/** The bucket with the most incidents; of equal ones the latest, which is the one a reader is likelier to be asking about. */
export function peakOf(series: Point[]): Point | null {
  return series.reduce<Point | null>((best, p) => (p.count > 0 && (!best || p.count >= best.count) ? p : best), null);
}

/** The window's incidents by class; a class with none is left out. */
export const classTotals = (series: Point[]): [Class, number][] =>
  CLASSES.map((c): [Class, number] => [c, series.reduce((n, p) => n + p[c], 0)]).filter(([, n]) => n > 0);

const end = (r: Row) => Date.parse(r.progress.until ?? "") || Infinity;
const byUntil = (a: Row, b: Row) => (end(a) < end(b) ? -1 : end(a) > end(b) ? 1 : 0);

/**
 * What waits for a person and what does not, as of `now`. The open list is one page; when it is shorter than its
 * total the `needs_you` list names the rows that wait. `count` also counts the waiting rows that neither list shows.
 */
export function queue(open: Page | undefined, needs: Page | undefined, now: Date, decided: ReadonlyMap<number, string | null> = new Map()) {
  const rows = new Map<number, Row>();
  for (const r of [...(needs?.items ?? []), ...(open?.items ?? [])]) rows.set(r.id, r);
  const all = [...rows.values()];
  // A proposal whose window ended is no proposal: progressView says so, and so does everything built on it.
  // `decided`: proposals (an incident AND its `until`) that the incident's own detail, fresher than the list, says are no longer open.
  // A new proposal for the same incident has another `until` and shows up again.
  const waits = (r: Row) => !(decided.has(r.id) && decided.get(r.id) === r.progress.until) && progressView(r.progress, now).kind === "needs";
  const waiting = all.filter(waits);
  const first = [...waiting].sort(byUntil)[0] ?? null;
  const hidden = needs ? Math.max(0, needs.total - needs.items.length) : 0;
  return { first, count: waiting.length + hidden, rows: [...waiting.filter((r) => r !== first), ...all.filter((r) => !waits(r))] };
}

/** How many buckets a running figure takes in: a week of a month, three days of a week, six hours of a day. */
const SPAN = { "30d": 7, "7d": 3, "24h": 6 } as const;

/**
 * The line of a fact as running figures: each point is taken over the last buckets up to it, as a sum over a sum
 * (never a mean of percentages), so that quiet days do not cut the line to pieces. null only where the whole stretch has no base.
 */
export function running(series: Point[], range: O["range"], part: (p: Point) => [number, number]): (number | null)[] {
  const span = SPAN[range];
  return series.map((_, i) => {
    const [num, den] = series.slice(Math.max(0, i - span + 1), i + 1).map(part).reduce(([a, b], [n, d]) => [a + n, b + d], [0, 0]);
    return den > 0 ? num / den : null;
  });
}

export const resolvedShare = (p: Point): [number, number] => [p.resolved, p.count];
/** Weighted by the incidents each bucket resolved: a bucket with no mean has no weight. */
export const resolveTime = (p: Point): [number, number] => (p.mttr_ms === null ? [0, 0] : [p.mttr_ms * p.resolved, p.resolved]);
export const heldShare = (p: Point): [number, number] => [p.held, p.checked];

/** Tokens per bucket; a bucket with no call is 0, not a gap. */
export const tokensOf = (series: Point[]): number[] => series.map((p) => p.tokens);
/** Cost per bucket: 0 where there was no call, null where there were calls and none has a price. */
export const costOf = (series: Point[]): (number | null)[] => series.map((p) => (p.tokens === 0 ? 0 : p.cost_usd));
