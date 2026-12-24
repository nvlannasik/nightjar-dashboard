import type { ListQuery } from "../../api/queries";

// Ported from the TS dashboard's filters.ts. The page's URL keeps TS's names (resolved, from/to
// as dates), so every old link still lands; only toApi knows the API's.

/** One page is ten rows, everywhere. Page size is not a filter, and no URL can widen it. */
export const PAGE_SIZE = 10;
const PAGE_MAX = 1_000_000; // far past any real list, short of the integer the API's OFFSET would refuse

/** What a post-remediation check can conclude. The URL is gated on it: any other value matches nothing. */
export const VERDICTS = ["recovered", "unchanged", "worse", "inconclusive"] as const;
type Verdict = (typeof VERDICTS)[number];

export type Filters = {
  /** A calendar day, YYYY-MM-DD, as the date field holds it. */
  from: string | null; to: string | null;
  alertname: string | null; namespace: string | null;
  /** Any text: a link may name a severity the form's options do not list. */
  severity: string | null;
  resolved: boolean | null;
  /** URL-only, with a chip to remove it: set by following a figure that names it. */
  verdict: Verdict | null;
  /** Multi-cluster only. */
  cluster: string | null;
  /** Free text, looked for in the alert, the namespace and the analysis. */
  q: string | null;
  page: number;
};

/** The most the filter field holds, and the most an address keeps. */
export const Q_MAX = 100;

const str = (p: URLSearchParams, k: string): string | null => {
  // eslint-disable-next-line no-control-regex -- control bytes in text make Postgres reject the query
  const v = p.get(k)?.trim().replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "");
  return v || null;
};

// A day that does not exist (02-30) would roll into March in `new Date`, so it must round-trip.
const day = (p: URLSearchParams, k: string): string | null => {
  const v = str(p, k);
  const m = v && /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  return m && new Date(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!)).toISOString().slice(0, 10) === v ? v : null;
};

// An unrecognised value is no filter, never a boolean that contradicts the link.
const resolved = (p: URLSearchParams): boolean | null => {
  const v = p.get("resolved")?.trim().toLowerCase();
  return v === "true" || v === "1" || v === "yes" ? true : v === "false" || v === "0" || v === "no" ? false : null;
};

export function parseFilters(p: URLSearchParams): Filters {
  const verdict = str(p, "verdict");
  const cluster = str(p, "cluster");
  const page = parseInt(p.get("page") ?? "", 10);
  return {
    from: day(p, "from"), to: day(p, "to"),
    alertname: str(p, "alertname"), namespace: str(p, "namespace"), severity: str(p, "severity"),
    resolved: resolved(p),
    verdict: (VERDICTS as readonly string[]).includes(verdict ?? "") ? (verdict as Verdict) : null,
    // A cluster name's own shape (the agent's registry rule); anything else cannot name one.
    cluster: cluster && /^[a-z0-9][a-z0-9-]*$/.test(cluster) ? cluster : null,
    q: str(p, "q")?.slice(0, Q_MAX).trim() || null,
    page: Number.isFinite(page) ? Math.max(1, Math.min(PAGE_MAX, page)) : 1,
  };
}

/** The query string (no `?`) for these filters: page 1 and empty values left out, in the form's order. */
export function toSearch(f: Filters): string {
  const q = new URLSearchParams();
  for (const k of ["from", "to", "alertname", "namespace", "severity"] as const) if (f[k]) q.set(k, f[k]);
  if (f.resolved !== null) q.set("resolved", String(f.resolved));
  if (f.verdict) q.set("verdict", f.verdict);
  if (f.cluster) q.set("cluster", f.cluster);
  if (f.q) q.set("q", f.q);
  if (f.page > 1) q.set("page", String(f.page));
  return q.toString();
}

export const incidentsHref = (f: Filters): string => {
  const s = toSearch(f);
  return s ? `/incidents?${s}` : "/incidents";
};

// The reader's own midnight, not UTC's: a reader in WIB who picks 20 December means 20 December
// there. `to` names a day to include, so the instant asked for is the start of the next one.
const instant = (d: string, plusDays: number): string => {
  const [y, m, dd] = d.split("-").map(Number) as [number, number, number];
  return new Date(y, m - 1, dd + plusDays).toISOString().replace(".000Z", "Z");
};

/** The API's query. With no filters it is `{}`, which is what the Overview asks for. */
export function toApi(f: Filters): ListQuery {
  const q: ListQuery = {};
  if (f.from) q.from = instant(f.from, 0);
  if (f.to) q.to = instant(f.to, 1);
  for (const k of ["alertname", "namespace", "severity", "verdict", "cluster", "q"] as const) if (f[k]) q[k] = f[k] as never;
  if (f.resolved !== null) q.state = f.resolved ? "resolved" : "open";
  if (f.page > 1) q.page = f.page;
  return q;
}

// Pages either side of the current one before a run is elided.
const SPAN = 2;

/**
 * The page numbers to offer: `1 … 4 5 [6] 7 8 … 26`, `null` being a gap. A run is elided only
 * when that saves a step: one hidden page is printed rather than replaced by an ellipsis.
 */
export function pageWindow(current: number, last: number): (number | null)[] {
  const want = new Set<number>([1, last]);
  for (let p = current - SPAN; p <= current + SPAN; p++) if (p >= 1 && p <= last) want.add(p);
  const out: (number | null)[] = [];
  for (const p of [...want].sort((a, b) => a - b)) {
    const prev = out.at(-1);
    if (typeof prev === "number" && p - prev > 1) out.push(p - prev === 2 ? p - 1 : null);
    out.push(p);
  }
  return out;
}
