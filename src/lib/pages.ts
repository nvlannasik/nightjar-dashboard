/** One page is ten rows, everywhere. Page size is not a filter, and no URL can widen it. */
export const PAGE_SIZE = 10;
/** Far past any real list, short of the integer the API's OFFSET would refuse. */
export const PAGE_MAX = 1_000_000;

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
