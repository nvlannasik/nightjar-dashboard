import { describe, expect, it } from "vitest";
import { bucket } from "../../test/fixtures";
import { drawnOpen, needsRow } from "../../test/overviews";
import { blocksOf, classTotals, peakOf, queue } from "./model";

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
