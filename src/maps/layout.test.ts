import { describe, expect, it } from "vitest";
import { topology, topologyLong, topologyReal } from "../test/topology";
import { layoutBoxes, type Placed } from "./layout";
import { SIZE } from "./card-variants";
import { buildGraph } from "./topology-graph";

const place = (t: Parameters<typeof buildGraph>[0]) => {
  const g = buildGraph(t);
  return { g, ...layoutBoxes(g.nodes.map((n) => ({ id: n.id, ...SIZE[n.kind] })), g.edges) };
};
const at = (boxes: Placed[], id: string) => boxes.find((b) => b.id === id)!;
const overlap = (a: Placed, b: Placed) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

describe("layoutBoxes", () => {
  it("every position is a number and everything is inside the drawing", () => {
    for (const t of [topology, topologyLong, topologyReal]) {
      const { boxes, width, height } = place(t);
      for (const b of boxes) {
        expect([b.x, b.y].every(Number.isFinite)).toBe(true);
        expect([b.x >= 0, b.y >= 0, b.x + b.width <= width, b.y + b.height <= height]).toEqual([true, true, true, true]);
      }
    }
  });

  it("reads left to right: callers, the agent, what it needs, and what hangs off that", () => {
    const { boxes } = place(topology);
    const x = (id: string) => at(boxes, id).x;
    expect(x("in-0")).toBeLessThan(x("agent"));
    expect(x("agent")).toBeLessThan(x("out-0"));
    expect(x("agent")).toBeLessThan(x("mcp"));
    expect(x("worker")).toBeLessThan(x("backend:heavy-a"));
    expect(x("worker")).toBeLessThan(x("queue-sqs-response"));
  });

  it("no two boxes overlap, however many there are", () => {
    for (const t of [topology, topologyLong, topologyReal]) {
      const { boxes } = place(t);
      boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => expect(overlap(a, b), `${a.id} and ${b.id}`).toBe(false)));
    }
    const many = { ...topology, backends: Array.from({ length: 20 }, (_, i) => ({ ...topology.backends[1]!, name: `b${i}` })) };
    const { boxes } = place(many);
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => expect(overlap(a, b), `${a.id} and ${b.id}`).toBe(false)));
  });

  it("an empty graph is an empty drawing", () => {
    expect(layoutBoxes([], [])).toEqual({ boxes: [], width: 16, height: 16 });
  });
});
