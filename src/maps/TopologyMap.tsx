import type { Edge } from "@xyflow/react";
import { useMemo } from "react";
import { Choice, nodeTypes, type CardNode } from "./cards";
import { SIZE } from "./card-variants";
import { MapFrame } from "./Frame";
import { layoutBoxes } from "./layout";
import { AGENT_ID, type TopoGraph } from "./topology-graph";

/** The topology page's map, and the one thing the page loads late: React Flow and dagre are most of what the page weighs. */
export default function TopologyMap({ graph, current, to }: { graph: TopoGraph; current: string | null; to: (id: string) => string }) {
  const { nodes, edges } = useMemo(() => {
    const laid = layoutBoxes(graph.nodes.map((n) => ({ id: n.id, ...SIZE[n.kind] })), graph.edges);
    const at = new Map(laid.boxes.map((b) => [b.id, b]));
    const nodes: CardNode[] = graph.nodes.map((n) => {
      const b = at.get(n.id)!;
      return { id: n.id, type: "card", position: { x: b.x, y: b.y }, width: b.width, height: b.height, data: { kind: n.kind, title: n.title, sub: n.sub, icon: n.icon, off: !n.configured } };
    });
    const edges: Edge[] = graph.edges.map((e) => ({ id: e.id, source: e.source, target: e.target, type: "smoothstep", pathOptions: { borderRadius: 8 }, className: e.off ? "nj-edge nj-edge--off" : "nj-edge", domAttributes: { "aria-hidden": true } }));
    return { nodes, edges };
  }, [graph]);
  const choice = useMemo(() => ({ current, to }), [current, to]);
  return (
    <Choice value={choice}>
      <MapFrame nodes={nodes} edges={edges} nodeTypes={nodeTypes} label="What the agent depends on, as a map" anchor={AGENT_ID} />
    </Choice>
  );
}
