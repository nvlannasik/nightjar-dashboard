import { describe, expect, it } from "vitest";
import { bucket } from "../../test/fixtures";
import { drawnOpen, needsRow } from "../../test/overviews";
import { blocksOf, classTotals, costOf, heldShare, peakOf, queue, resolvedShare, resolveTime, running, tokensOf } from "./model";

const at = (n: number) => `2026-12-${String(n).padStart(2, "0")}T00:00:00Z`;

describe("peakOf", () => {
  it("is the latest of equal days, and nothing when no day had an incident", () => {
    expect(peakOf([bucket(at(1), 3), bucket(at(2), 3), bucket(at(3), 1)])?.at).toBe(at(2));
    expect(peakOf([bucket(at(1), 0)])).toBeNull();
    expect(peakOf([])).toBeNull();
  });
});

describe("blocksOf and classTotals", () => {
  const p = { ...bucket(at(1), 5), critical: 2, warning: 1, lower: 1 };
  it("one block per incident, the worst at the foot, plain ones for what the classes do not account for", () => {
    expect(blocksOf(p)).toEqual(["critical", "critical", "warning", "lower", "plain"]);
  });
  it("the classes with some, in order", () => {
    expect(classTotals([p, p])).toEqual([["critical", 4], ["warning", 2], ["lower", 2]]);
    expect(classTotals([bucket(at(1), 0)])).toEqual([]);
  });
});

describe("queue", () => {
  const now = new Date("2026-12-22T09:00:00Z");
  it("the first is the proposal whose window ends first, and one that has ended no longer waits", () => {
    const sooner = { ...needsRow, id: 7, progress: { stage: "needs_you" as const, until: "2026-12-22T09:02:00Z" } };
    const ended = { ...needsRow, id: 8, progress: { stage: "needs_you" as const, until: "2026-12-22T08:59:00Z" } };
    const q = queue({ ...drawnOpen, items: [ended, needsRow, sooner], total: 3 }, undefined, now);
    expect(q.first?.id).toBe(7);
    expect(q.count).toBe(2);
    expect(q.rows.map((r) => r.id)).toEqual([201, 8]);
  });
  it("counts the waiting rows the open page does not hold", () => {
    const q = queue({ ...drawnOpen, items: [], total: 9 }, { ...drawnOpen, items: [needsRow], total: 4 }, now);
    expect(q.count).toBe(4);
    expect(q.first?.id).toBe(201);
  });
});

describe("running figures", () => {
  // A month of mostly empty days: the figures per day are gaps, the running ones are a line.
  const days = Array.from({ length: 14 }, (_, i) => ({ ...bucket(at(i + 1), 0) }));
  days[2] = { ...days[2]!, count: 4, resolved: 3, mttr_ms: 40 * 60_000, checked: 2, held: 1 };
  days[5] = { ...days[5]!, count: 1, resolved: 1, mttr_ms: 10 * 60_000, checked: 0, held: 0 };
  days[9] = { ...days[9]!, count: 5, resolved: 0, mttr_ms: null, checked: 3, held: 3 };
  it("is a sum over a sum over the last seven days, and null only where the stretch has no base", () => {
    const line = running(days, "30d", resolvedShare);
    expect(line.slice(0, 2)).toEqual([null, null]);
    expect(line[2]).toBe(3 / 4);
    expect(line[5]).toBe(4 / 5);
    // day 9 sees days 3..9: 5 resolved... 1 of 6 incidents is wrong; it is 1 of (1 + 5)
    expect(line[9]).toBe(1 / 6);
    // day 12 sees days 6..12: only the 5 of day 10
    expect(line[12]).toBe(0);
    expect(line[13]).toBe(0);
  });
  it("the time to resolve is weighted by what each bucket resolved, a bucket without a mean has no weight", () => {
    const line = running(days, "30d", resolveTime);
    expect(line[5]).toBe(((40 * 3 + 10 * 1) / 4) * 60_000);
    expect(line[9]).toBe((10 * 1) * 60_000);
    expect(line[13]).toBeNull();
  });
  it("held is over checked, and the window is shorter for a shorter range", () => {
    expect(running(days, "30d", heldShare)[9]).toBe(1);
    expect(running(days, "30d", heldShare)[5]).toBe(1 / 2);
    // three days of a 7-day range: day 2 is out of reach of day 5
    expect(running(days, "7d", heldShare)[5]).toBeNull();
    expect(running(days, "24h", heldShare)[7]).toBe(1 / 2);
    expect(running(days, "24h", heldShare)[8]).toBeNull();
  });
  it("tokens and cost are per bucket; no call is 0, and calls with no price are null", () => {
    const s = [{ ...bucket(at(1), 0) }, { ...bucket(at(2), 1), tokens: 500, cost_usd: null }, { ...bucket(at(3), 1), tokens: 500, cost_usd: 0.3 }];
    expect(tokensOf(s)).toEqual([0, 500, 500]);
    expect(costOf(s)).toEqual([0, null, 0.3]);
  });
});
