import dagre from "@dagrejs/dagre";

export type Box = { id: string; width: number; height: number };
export type Placed = { id: string; x: number; y: number; width: number; height: number };

const MARGIN = 16;

/**
 * Left to right: what calls the agent, the agent, what it needs (the order is the claim, and dagre ranks it from the edges).
 * Boxes carry their own size, because dagre needs it before anything is drawn: the card that fills a box and the number
 * here must agree, and nothing warns when they stop (a card taller than its box is cut). dagre reports a centre and the
 * map positions by the top left corner, so the one conversion is here. `width` and `height` are the whole drawing.
 */
export function layoutBoxes(boxes: Box[], edges: { source: string; target: string }[]): { boxes: Placed[]; width: number; height: number } {
  const g = new dagre.graphlib.Graph();
  g.setGraph({ rankdir: "LR", ranksep: 64, nodesep: 14, marginx: MARGIN, marginy: MARGIN });
  g.setDefaultEdgeLabel(() => ({}));
  for (const b of boxes) g.setNode(b.id, { width: b.width, height: b.height });
  for (const e of edges) g.setEdge(e.source, e.target);
  dagre.layout(g);
  const placed = boxes.map((b) => {
    const c = g.node(b.id);
    return { ...b, x: c.x - b.width / 2, y: c.y - b.height / 2 };
  });
  return {
    boxes: placed,
    width: Math.max(0, ...placed.map((p) => p.x + p.width)) + MARGIN,
    height: Math.max(0, ...placed.map((p) => p.y + p.height)) + MARGIN,
  };
}
