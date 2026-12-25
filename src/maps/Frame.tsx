import { Background, BackgroundVariant, ReactFlow, ReactFlowProvider, useNodesState, useReactFlow, type Edge, type Node, type NodeTypes } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { IconButton } from "../ui/button";
import { markDragEnd } from "./drag";

// Below this share of its natural size the map would be set in type too small to read, so it stays at its size and scrolls.
const READABLE = 0.8;
const MAX_HEIGHT = 640;
const MIN_HEIGHT = 280;
const FIT = { padding: 0.06, maxZoom: 1, duration: 0 };

const boundsOf = (nodes: Node[]) => ({
  width: Math.max(0, ...nodes.map((n) => n.position.x + (n.width ?? 0))) + 16,
  height: Math.max(0, ...nodes.map((n) => n.position.y + (n.height ?? 0))) + 16,
});

/** The width of an element, once it has one: null before the first measure (nothing is drawn into a box that has no size). */
function useWidth(ref: React.RefObject<HTMLElement | null>): number | null {
  const [w, setW] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setW(el.clientWidth);
    read();
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, [ref]);
  return w;
}

function Flow({ nodes, edges, nodeTypes, compact, label }: { nodes: Node[]; edges: Edge[]; nodeTypes: NodeTypes; compact: boolean; label: string }) {
  const [shown, , onNodesChange] = useNodesState(nodes);
  const rf = useReactFlow();
  return (
    <ReactFlow
      nodes={shown} edges={edges} nodeTypes={nodeTypes} onNodesChange={onNodesChange} onNodeDragStop={markDragEnd}
      aria-label={label}
      // Nothing here connects, deletes or selects: the map shows, and a node is a link.
      nodesConnectable={false} nodesFocusable={false} edgesFocusable={false} elementsSelectable={false} deleteKeyCode={null} disableKeyboardA11y
      nodesDraggable={!compact} panOnDrag={!compact} zoomOnPinch={!compact} zoomOnDoubleClick={false}
      // The wheel is never the map's: a map that takes the scroll traps a reader who is on the way to what is below it. Zoom is
      // Ctrl or Cmd with the wheel (React Flow's own default is Meta alone, which is nothing on Linux or Windows).
      zoomOnScroll={false} panOnScroll={false} preventScrolling={false} zoomActivationKeyCode={["Control", "Meta"]}
      minZoom={0.2} maxZoom={2.5}
      {...(compact ? { defaultViewport: { x: 0, y: 0, zoom: 1 } } : { fitView: true, fitViewOptions: FIT })}
    >
      <Background variant={BackgroundVariant.Dots} gap={20} size={1} />
      {!compact && (
        <div className="nj-map__tools" role="group" aria-label="Map controls">
          <IconButton icon="minus" label="Zoom out" onClick={() => void rf.zoomOut({ duration: 0 })} />
          <IconButton icon="plus" label="Zoom in" onClick={() => void rf.zoomIn({ duration: 0 })} />
          <IconButton icon="maximize" label="Fit the map" onClick={() => void rf.fitView(FIT)} />
        </div>
      )}
    </ReactFlow>
  );
}

/**
 * A map in a frame. Wide: it is fitted to the frame, a card can be dragged, the wheel with Ctrl or Cmd zooms, and Zoom out, Zoom in
 * and Fit are buttons. Narrow: it keeps its size and the frame scrolls sideways (a drag is the page's own scroll, and a finger is
 * never caught by the map), starting at `anchor`. Both are one drawing; only how it is held changes with the width.
 */
export function MapFrame({ nodes, edges, nodeTypes, label, anchor }: { nodes: Node[]; edges: Edge[]; nodeTypes: NodeTypes; label: string; anchor?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const width = useWidth(box);
  const size = useMemo(() => boundsOf(nodes), [nodes]);
  const compact = width !== null && width / size.width < READABLE;
  const height = compact ? size.height : Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, size.height));
  // New data re-lays the map out, and so drops a reader's drags: what was moved by hand would overlap what came.
  const [seen, setSeen] = useState({ nodes, n: 0 });
  if (seen.nodes !== nodes) setSeen({ nodes, n: seen.n + 1 });
  const start = nodes.find((n) => n.id === anchor)?.position.x ?? 0;
  useEffect(() => {
    if (compact && box.current) box.current.scrollLeft = Math.max(0, start - 16);
  }, [compact, start]);
  return (
    <div className="nj-map" data-compact={compact || undefined}>
      <div className="nj-map__scroll" ref={box}>
        <div className="nj-map__canvas" style={{ height, width: compact ? size.width : undefined }}>
          {width !== null && (
            <ReactFlowProvider key={`${compact}-${seen.n}`}>
              <Flow nodes={nodes} edges={edges} nodeTypes={nodeTypes} compact={compact} label={label} />
            </ReactFlowProvider>
          )}
        </div>
      </div>
    </div>
  );
}
