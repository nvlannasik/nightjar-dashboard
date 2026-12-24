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
export function queue(open: Page | undefined, needs: Page | undefined, now: Date) {
  const rows = new Map<number, Row>();
  for (const r of [...(needs?.items ?? []), ...(open?.items ?? [])]) rows.set(r.id, r);
  const all = [...rows.values()];
  // A proposal whose window ended is no proposal: progressView says so, and so does everything built on it.
  const waits = (r: Row) => progressView(r.progress, now).kind === "needs";
  const waiting = all.filter(waits);
  const first = [...waiting].sort(byUntil)[0] ?? null;
  const hidden = needs ? Math.max(0, needs.total - needs.items.length) : 0;
  return { first, count: waiting.length + hidden, rows: [...waiting.filter((r) => r !== first), ...all.filter((r) => !waits(r))] };
}
