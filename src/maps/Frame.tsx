import { Background, BackgroundVariant, ReactFlow, ReactFlowProvider, useNodesInitialized, useNodesState, useReactFlow, type Edge, type Node, type NodeTypes, type ReactFlowInstance } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { IconButton } from "../ui/button";
import { Dense, MANY_CARDS, markDragEnd } from "./drag";

// The smallest type on a card is 12.5px; below this share of its size it would be under 11px, so a map that would need less than
// this stays at its size and the frame scrolls, and one that is too tall is shown at this size and panned, not squeezed.
const READABLE = 0.88;
const MAX_HEIGHT = 640;
const MIN_HEIGHT = 280;
const FIT = { padding: 0.06, minZoom: READABLE, maxZoom: 1, duration: 0 };

type Size = { width: number; height: number };

/**
 * Fits the map to the frame. A map too tall for the frame at the smallest readable size is not squeezed: it is shown at that size
 * from its top, and panned (the library would centre it, and its first rows would be above the frame).
 */
function fit(rf: ReactFlowInstance, map: Size, frame: Size): void {
  if (map.height * READABLE > frame.height) {
    const zoom = Math.min(1, Math.max(READABLE, frame.width / map.width));
    void rf.setViewport({ x: (frame.width - map.width * zoom) / 2, y: 0, zoom });
  } else void rf.fitView(FIT);
}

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

function Flow({ nodes, edges, nodeTypes, compact, touch, label, width, height, map }: { nodes: Node[]; edges: Edge[]; nodeTypes: NodeTypes; compact: boolean; touch: boolean; label: string; width: number; height: number; map: Size }) {
  // A card is a link: it takes a tap whatever the width, and a finger on it scrolls the frame rather than moving it. A node that says it is not draggable (a lane's name) is left as it is.
  const [shown, , onNodesChange] = useNodesState(nodes.map((n) => (n.draggable === false ? n : { ...n, draggable: !compact && !touch, style: { ...n.style, pointerEvents: "all" as const } })));
  const rf = useReactFlow();
  // The map is fitted once its cards are measured (they are not drawn before), and again when the frame's width changes.
  const measured = useNodesInitialized();
  useEffect(() => { if (measured && !compact) fit(rf, map, { width, height }); }, [measured, compact, rf, height, width, map]);
  // A card the keyboard reaches is brought into the frame (narrow, the browser scrolls the frame itself; wide, the library draws the map, so it pans it).
  const bring = (e: React.FocusEvent) => {
    if (compact) return;
    // only a keyboard focus brings the card in: a press on a cut card is still a click
    try { if (!(e.target as Element).matches(":focus-visible")) return; } catch { /* no :focus-visible: treat as keyboard */ }
    const id = (e.target as Element).closest<HTMLElement>(".react-flow__node")?.dataset.id;
    const n = id ? rf.getNode(id) : undefined;
    // the browser also scrolls a frame that hides its overflow to a focused card: the map is moved by the library, not by that
    (e.currentTarget as HTMLElement).closest(".nj-map__scroll")?.scrollTo?.(0, 0);
    if (!n) return;
    const { x, y, zoom } = rf.getViewport();
    const [left, top] = [x + n.position.x * zoom, y + n.position.y * zoom];
    if (left < 0 || top < 0 || left + (n.width ?? 0) * zoom > width || top + (n.height ?? 0) * zoom > height) void rf.setCenter(n.position.x + (n.width ?? 0) / 2, n.position.y + (n.height ?? 0) / 2, { zoom, duration: 0 });
  };
  return (
    <ReactFlow onFocus={bring}
      nodes={shown} edges={edges} nodeTypes={nodeTypes} onNodesChange={onNodesChange} onNodeDragStop={markDragEnd}
      aria-label={label}
      // Nothing here connects, deletes or selects: the map shows, and a node is a link.
      nodesConnectable={false} nodesFocusable={false} edgesFocusable={false} elementsSelectable={false} deleteKeyCode={null} disableKeyboardA11y
      nodesDraggable={!compact && !touch} panOnDrag={!compact && !touch} zoomOnPinch={!compact && !touch} zoomOnDoubleClick={false}
      // The wheel is never the map's: a map that takes the scroll traps a reader who is on the way to what is below it. With
      // preventScrolling off the library lets through only a wheel event that carries ctrlKey, so Ctrl is the key (Cmd and a mouse wheel
      // carry none): that is what the legend says.
      zoomOnScroll={false} panOnScroll={false} preventScrolling={false} zoomActivationKeyCode={["Control"]}
      minZoom={0.2} maxZoom={2.5}
      defaultViewport={{ x: 0, y: 0, zoom: 1 }}
    >
      <Background variant={BackgroundVariant.Dots} gap={20} size={1} />
      {!compact && (
        <div className="nj-map__tools" role="group" aria-label="Map controls">
          <IconButton icon="minus" label="Zoom out" onClick={() => void rf.zoomOut({ duration: 0 })} />
          <IconButton icon="plus" label="Zoom in" onClick={() => void rf.zoomIn({ duration: 0 })} />
          <IconButton icon="maximize" label="Fit the map" onClick={() => fit(rf, map, { width, height })} />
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
  // A touch screen never drags a card, at any width: a finger scrolls the page (the zoom buttons stay).
  const touch = useMemo(() => window.matchMedia?.("(pointer: coarse)").matches ?? false, []);
  const compact = width !== null && width / size.width < READABLE;
  const height = compact ? size.height : Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, size.height));
  // New data re-lays the map out, and so drops a reader's drags: what was moved by hand would overlap what came.
  const [seen, setSeen] = useState({ nodes, n: 0 });
  if (seen.nodes !== nodes) setSeen({ nodes, n: seen.n + 1 });
  const start = nodes.find((n) => n.id === anchor)?.position.x ?? 0;
  useEffect(() => {
    if (compact && box.current) box.current.scrollLeft = Math.max(0, start - 16);
  }, [compact, start]);
  // Many cards: the map is one stop (its cards are not tab stops; the page's list or table has them all), and a link before it goes past it.
  const dense = nodes.filter((n) => n.type !== "head").length > MANY_CARDS;
  const after = useRef<HTMLSpanElement>(null);
  return (
    <div className="nj-map" data-compact={compact || undefined} data-touch={touch || undefined}>
      {dense && <a className="nj-skip" href="#" onClick={(e) => { e.preventDefault(); after.current?.focus(); }}>Skip the map</a>}
      <div className="nj-map__scroll" ref={box} {...(dense ? { tabIndex: 0, role: "group", "aria-label": label } : {})}>
        <div className="nj-map__canvas" style={{ height, width: compact ? size.width : undefined }}>
          {width !== null && (
            <Dense value={dense}>
              <ReactFlowProvider key={`${compact}-${seen.n}`}>
                <Flow nodes={nodes} edges={edges} nodeTypes={nodeTypes} compact={compact} touch={touch} label={label} width={width} height={height} map={size} />
              </ReactFlowProvider>
            </Dense>
          )}
        </div>
      </div>
      {dense && <span ref={after} tabIndex={-1} />}
    </div>
  );
}
