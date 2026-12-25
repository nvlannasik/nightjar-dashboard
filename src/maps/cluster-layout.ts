import type { ClusterGraph, Lane } from "./cluster-graph";

export type Box = { id: string; x: number; y: number; width: number; height: number };

// The size of a card is the box it is painted into (the stylesheet's numbers agree with these); the widths of the lanes are what the
// names of a real cluster need before they are cut with an ellipsis, and add up to about the width of the page's column.
const ROW = 48;
const STEP = 64;
const PAD = 14;
const GAP = 32;
const HEAD = 20;
const TOP = PAD + HEAD + 14;
export const LANES: ReadonlyArray<{ lane: Lane; label: string; width: number }> = [
  { lane: "host", label: "Address", width: 168 },
  { lane: "service", label: "Service", width: 184 },
  { lane: "workload", label: "Runs", width: 200 },
  { lane: "declared", label: "Declared in", width: 136 },
];

/** A card's x is its lane and its y is its row: the layout is arithmetic, because the rows are the claim (one workload, one line). */
export function layoutLanes(graph: ClusterGraph): { boxes: Box[]; heads: (Box & { label: string })[]; width: number; height: number } {
  const x = new Map<Lane, number>();
  let at = PAD;
  for (const l of LANES) { x.set(l.lane, at); at += l.width + GAP; }
  const width = at - GAP + PAD;
  const wide = new Map(LANES.map((l) => [l.lane, l.width]));
  const boxes = graph.nodes.map((n) => ({ id: n.id, x: x.get(n.lane)!, y: TOP + n.row * STEP, width: wide.get(n.lane)!, height: ROW }));
  const rows = Math.max(0, ...graph.nodes.map((n) => n.row + 1));
  return {
    boxes,
    heads: LANES.map((l) => ({ id: `head/${l.lane}`, label: l.label, x: x.get(l.lane)!, y: PAD, width: l.width, height: HEAD })),
    width,
    height: TOP + Math.max(0, rows * STEP - (STEP - ROW)) + PAD,
  };
}
