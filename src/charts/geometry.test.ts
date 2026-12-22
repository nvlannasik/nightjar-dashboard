import { describe, expect, it } from "vitest";
import { donutArcs, lineGeometry, shareWidths } from "./geometry";

describe("lineGeometry", () => {
  const g = lineGeometry([14, 9, 22]);
  it("heights are percentages of the largest value, one decimal", () => {
    expect(g.h).toEqual([63.6, 40.9, 100]);
  });
  it("the vertices are the dots' heights inverted for SVG's y-down axis, x at column centres", () => {
    expect(g.stroke).toBe("16.67,36.4 50,59.1 83.33,0");
  });
  it("the area is the line closed down to the baseline", () => {
    expect(g.area).toBe(`16.67,100 ${g.stroke} 83.33,100`);
  });
  it("names the peak and the period in progress", () => {
    expect(g.peakAt).toBe(2);
    expect(g.current).toBe(2);
  });
  it("an all-zero series has no peak, and a flat line along the baseline", () => {
    const z = lineGeometry([0, 0]);
    expect(z.peakAt).toBe(-1);
    expect(z.stroke).toBe("25,100 75,100");
    expect(JSON.stringify(z)).not.toMatch(/NaN|Infinity|null,/);
  });
  it("one point is a dot with no line; none is nothing", () => {
    const one = lineGeometry([5]);
    expect(one.h).toEqual([100]);
    expect(one.stroke).toBeNull();
    expect(one.area).toBeNull();
    expect(lineGeometry([]).h).toEqual([]);
  });
  it("a value that is not a finite positive number lands on 0", () => {
    const g2 = lineGeometry([12, Number.NaN, -3, Number.POSITIVE_INFINITY]);
    expect(g2.h).toEqual([100, 0, 0, 0]);
    expect(g2.stroke).not.toMatch(/NaN/);
  });
  it("thinning is counted from the end, so the newest label always survives", () => {
    const t = lineGeometry([1, 2, 3, 4]);
    expect(t.thin).toEqual([true, false, true, false]);
    expect(t.dense).toBe(false);
    expect(t.thin4.some(Boolean)).toBe(false);
  });
  it("a dense series names every second period, every fourth at the narrow step, and the newest", () => {
    const d = lineGeometry(Array.from({ length: 31 }, (_, i) => i % 3));
    expect(d.dense).toBe(true);
    expect(d.thin.filter((x) => !x)).toHaveLength(16);
    // shown at the narrow step: not thin and not thin4
    expect(d.thin.map((x, i) => !x && !d.thin4[i]).filter(Boolean)).toHaveLength(8);
    expect(d.thin[30]).toBe(false);
    expect(d.thin4[30]).toBe(false);
  });
  it("a short series is not dense", () => {
    expect(lineGeometry([1, 2]).dense).toBe(false);
  });
});

describe("donutArcs", () => {
  it("each arc is its share of 100 less the gap; offsets keep the full share", () => {
    const { arcs, total } = donutArcs([12, 31, 7]);
    expect(total).toBe(50);
    expect(arcs.map((a) => `${a!.dash} ${a!.rest}`)).toEqual(["23.2 76.8", "61.2 38.8", "13.2 86.8"]);
    expect(arcs.map((a) => a!.offset)).toEqual([0, -24, -86]);
  });
  it("one slice is a closed ring", () => {
    expect(donutArcs([5]).arcs[0]).toEqual({ dash: 100, rest: 0, offset: 0 });
  });
  it("a zero slice draws no arc and takes no gap", () => {
    const { arcs } = donutArcs([0, 3, 1]);
    expect(arcs[0]).toBeNull();
    expect(arcs[1]!.offset).toBe(0);
  });
  it("an empty or all-zero set has a zero total, never NaN", () => {
    expect(donutArcs([]).total).toBe(0);
    expect(donutArcs([0, Number.NaN]).arcs).toEqual([null, null]);
  });
  it("a tiny slice among many keeps a visible floor", () => {
    expect(donutArcs([1000, 1]).arcs[1]!.dash).toBe(0.3);
  });
});

describe("shareWidths", () => {
  it("a part's width is its value, and a bad one is 0", () => {
    expect(shareWidths([12, 31, 7, Number.NaN])).toEqual({ values: [12, 31, 7, 0], total: 50 });
  });
});
