import type { MemoryQuery } from "../../api/queries";
import type { components } from "../../api/schema";
import { PAGE_MAX } from "../../lib/pages";
import { fmtInt } from "../../lib/format";

type Key = components["schemas"]["MemoryKey"];

/** The agent's own bound on the rows of each tier of a key's page: a list this long may hold more. */
export const TIER_LIMIT = 20;
/** The agent refuses a name longer than this many BYTES (not characters). */
export const NAME_BYTES = 200;
const enc = new TextEncoder();
export const tooLong = (s: string | null | undefined): boolean => !!s && enc.encode(s).length > NAME_BYTES;

/** The link to one key's page. No `ns` is the key with no namespace, never "any namespace". */
export function keyHref(alertname: string, namespace: string | null): string {
  const q = new URLSearchParams({ name: alertname });
  if (namespace !== null) q.set("ns", namespace);
  return `/memory/alert?${q.toString()}`;
}

export type MemoryFilters = { alertname: string | null; namespace: string | null; page: number };

// eslint-disable-next-line no-control-regex -- control bytes in a name make the agent refuse the read
const text = (p: URLSearchParams, k: string) => p.get(k)?.trim().replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "")|| null;

export function parseMemory(p: URLSearchParams): MemoryFilters {
  const page = parseInt(p.get("page") ?? "", 10);
  return { alertname: text(p, "alertname"), namespace: text(p, "namespace"), page: Number.isFinite(page) ? Math.max(1, Math.min(PAGE_MAX, page)) : 1 };
}

/** A name in the address that the agent would refuse: the page says so and asks nothing. */
export const hasLongName = (f: MemoryFilters): boolean => tooLong(f.alertname) || tooLong(f.namespace);

export function memoryHref(f: MemoryFilters): string {
  const q = new URLSearchParams();
  if (f.alertname) q.set("alertname", f.alertname);
  if (f.namespace) q.set("namespace", f.namespace);
  if (f.page > 1) q.set("page", String(f.page));
  const s = q.toString();
  return s ? `/memory?${s}` : "/memory";
}

export const toQuery = (f: MemoryFilters): MemoryQuery => ({
  ...(f.alertname ? { alertname: f.alertname } : {}), ...(f.namespace ? { namespace: f.namespace } : {}), ...(f.page > 1 ? { page: f.page } : {}),
});

const fix = (n: number) => `${fmtInt(n)} ${n === 1 ? "fix" : "fixes"}`;

/** What the fixes of a key came to. `worse` is the part that is bad news; the rest of what ran has no verdict that says it held or not. */
export function fixesOf(r: Pick<Key, "remediations" | "recovered" | "worse">): { held: string | null; worse: string | null; rest: string | null } {
  const rest = Math.max(0, r.remediations - r.recovered - r.worse);
  if (r.remediations === 0 && r.recovered === 0 && r.worse === 0) return { held: null, worse: null, rest: null };
  const settled = r.recovered + r.worse > 0;
  return {
    held: r.recovered > 0 ? `${fix(r.recovered)} held` : null,
    worse: r.worse > 0 ? `${fmtInt(r.worse)} made it worse` : null,
    // A fix that ran and was not judged (unchanged, unclear, not checked yet) is neither of the two.
    rest: rest > 0 ? (settled ? `${fmtInt(rest)} ${rest === 1 ? "did not hold or has no verdict" : "did not hold or have no verdict"}` : `${fix(rest)} tried, ${rest === 1 ? "not" : "none"} known to have held`) : null,
  };
}

/** How many times, for a count that stops at the tier's limit. */
export const times = (n: number, limit = TIER_LIMIT): string =>
  n >= limit ? `at least ${fmtInt(limit)} times` : n === 1 ? "once" : n === 2 ? "twice" : `${fmtInt(n)} times`;

/**
 * An answer a person recorded that confirms a cause: it holds one, and its outcome is not "unresolved". The agent's list counts
 * every answer (`learned`); only the rows tell these apart.
 */
export const confirms = (l: Pick<components["schemas"]["LearnedRow"], "confirmed_root_cause" | "outcome">): boolean => !!l.confirmed_root_cause?.trim() && l.outcome !== "unresolved";
