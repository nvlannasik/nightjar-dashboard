// The arithmetic of the three charts, ported from the TS dashboard's chart.ts. The components
// are thin over it: every position is computed once here and the dot, the label and the line
// read the same number.

/** One part of a whole, for the donut and the share bar. */
export type Slice = {
  label: string;
  value: number;
  /** The page's tone vocabulary (`tone()`), or "" for none. */
  tone: string;
  /** Where this part leads, if anywhere. */
  href?: string;
  /** What the legend prints in place of the bare number ("1.6M · 87%"). */
  display?: string;
  /** For a breakdown that is not severity: the part the figure is about, drawn in the accent. */
  lead?: boolean;
};

// A count that is not a finite positive number lands on 0, never on NaN in a style value.
export const clean = (n: number): number => (Number.isFinite(n) && n > 0 ? n : 0);

const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;

// Counted from the END, so the newest period (the one in progress) is never the label that goes.
const THIN_EVERY = 2;
// Past this many periods the labels cannot all fit even at full width (a 30-day window is 31).
export const DENSE_AFTER = 16;

export type Line = {
  /** Height of each point, in percent of the largest: the dot and the line read this one number. */
  h: number[];
  /** Polyline vertices, "x,y" in a 100x100 box; null for fewer than two points. */
  stroke: string | null;
  /** The same vertices closed down to the baseline. */
  area: string | null;
  /** Index of the highest point; -1 when nothing is above zero. */
  peakAt: number;
  /** Index of the period in progress. */
  current: number;
  dense: boolean;
  /** Per tick: `thin` is hidden at the narrow step (at every width when dense); `thin4` is also hidden at the narrow step when dense. */
  thin: boolean[];
  thin4: boolean[];
};

export function lineGeometry(raw: number[]): Line {
  const values = raw.map(clean);
  const top = Math.max(0, ...values);
  const max = top || 1;
  const n = values.length;
  const last = n - 1;
  const h = values.map((v) => Math.round((v / max) * 1000) / 10);
  // The x of a point is the CENTRE of its column, so vertices sit under their axis labels.
  const x = values.map((_, i) => round2(((i + 0.5) / n) * 100));
  const verts = values.map((_, i) => `${x[i]},${round2(100 - h[i]!)}`);
  const dense = n > DENSE_AFTER;
  const k = (i: number) => last - i;
  return {
    h,
    stroke: n < 2 ? null : verts.join(" "),
    area: n < 2 ? null : `${x[0]},100 ${verts.join(" ")} ${x[last]},100`,
    peakAt: top > 0 ? values.indexOf(top) : -1,
    current: last,
    dense,
    thin: values.map((_, i) => k(i) % THIN_EVERY !== 0),
    thin4: values.map((_, i) => dense && k(i) % THIN_EVERY === 0 && k(i) % (THIN_EVERY * 2) !== 0),
  };
}

// A circle of radius 100/(2π) has a circumference of exactly 100: a dash of <share> draws
// <share> percent, so a ring needs no arc maths.
export const R = 15.9155;
export const BOX = 42;
// Left between neighbouring arcs, so two slices in one tone (medium and low) still read as two.
const GAP = 0.8;

export type Arc = { dash: number; rest: number; offset: number };

export function donutArcs(raw: number[]): { arcs: (Arc | null)[]; total: number } {
  const values = raw.map(clean);
  const total = values.reduce((a, b) => a + b, 0);
  const drawn = values.filter((v) => v > 0).length;
  // The running offset is accumulated from the ROUNDED shares: rounding each separately leaves a
  // sub-pixel gap or overlap at every boundary.
  let cursor = 0;
  const arcs = values.map((v) => {
    if (v === 0) return null;
    const share = round1((v / total) * 100);
    const dash = drawn > 1 ? Math.max(0.3, round1(share - GAP)) : share;
    const offset = cursor;
    cursor = round1(cursor + share);
    return { dash, rest: round1(100 - dash), offset: offset === 0 ? 0 : -offset };
  });
  return { arcs, total };
}

export function shareWidths(raw: number[]): { values: number[]; total: number } {
  const values = raw.map(clean);
  return { values, total: values.reduce((a, b) => a + b, 0) };
}
