import type { Edge } from "@xyflow/react";
import { useMemo } from "react";
import { clusterNodeTypes, Where, type ClusterCardNode, type HeadNode } from "./cluster-cards";
import type { ClusterGraph } from "./cluster-graph";
import { layoutLanes } from "./cluster-layout";
import { MapFrame } from "./Frame";

/** The Cluster page's map, and the one thing the page loads late: React Flow is most of what it weighs. */
export default function ClusterMap({ graph, to, label }: { graph: ClusterGraph; to: (anchor: string) => string; label: string }) {
  const { nodes, edges, start } = useMemo(() => {
    const laid = layoutLanes(graph);
    const at = new Map(laid.boxes.map((b) => [b.id, b]));
    const cards = graph.nodes.map((n): ClusterCardNode => {
      const b = at.get(n.id)!;
      return { id: n.id, type: "cluster", position: { x: b.x, y: b.y }, width: b.width, height: b.height, draggable: true, data: { lane: n.lane, title: n.title, sub: n.sub, tone: n.tone, link: n.link } };
    });
    const heads = laid.heads.map((h): HeadNode => ({ id: h.id, type: "head", position: { x: h.x, y: h.y }, width: h.width, height: h.height, draggable: false, selectable: false, focusable: false, data: { label: h.label } }));
    const edges: Edge[] = graph.edges.map((e) => ({ id: e.id, source: e.source, target: e.target, type: "smoothstep", pathOptions: { borderRadius: 8 }, className: e.off ? "nj-edge nj-edge--off" : "nj-edge", domAttributes: { "aria-hidden": true } }));
    return { nodes: [...heads, ...cards], edges, start: graph.nodes.find((n) => n.lane === "workload")?.id };
  }, [graph]);
  return (
    <Where value={to}>
      <MapFrame nodes={nodes} edges={edges} nodeTypes={clusterNodeTypes} label={label} anchor={start} />
    </Where>
  );
}
