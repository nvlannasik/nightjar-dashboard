import type { components } from "../api/schema";

type S = components["schemas"];
export type Topology = S["Topology"];
export type ApiNode = S["TopologyNode"];
export type ApiBackend = S["TopologyBackend"];
export type ApiChild = S["TopologyChild"];

export type Kind = "inbound" | "agent" | "outbound" | "backend" | "queue";

/** What a node was made from: the pane of the page reads the record itself, so no sentence of it is kept here. */
export type Source =
  | { type: "agent"; provider: string }
  | { type: "node"; node: ApiNode }
  | { type: "backend"; backend: ApiBackend }
  | { type: "queue"; child: ApiChild; parent: ApiNode };

export type TopoNode = {
  id: string; kind: Kind; title: string;
  /** `null`: the line under the title is the state, not a fact the record holds (the stylesheet says "not set up"). */
  sub: string | null;
  /** The icon's name as the agent sends it ("db", "queue"), or ours for what the agent does not name; `icons.tsx` draws it. */
  icon: string | null; configured: boolean; source: Source;
};
/** `off`: the edge reaches (or leaves) something that is not set up. */
export type TopoEdge = { id: string; source: string; target: string; off: boolean };
export type TopoGraph = { nodes: TopoNode[]; edges: TopoEdge[] };

export const AGENT_ID = "agent";
export const MCP_ID = "mcp";
export const WORKER_ID = "worker";

// The two nodes the page speaks about by name: the agent gives them an id, and the address says `?node=mcp`.
const ALIAS: Record<string, string> = { "devops-mcp-server": MCP_ID, "llm-worker": WORKER_ID };
// What a lane is called to a reader (heavy and light are the agent's words).
const LANE: Record<string, string> = { heavy: "large", light: "small" };

/** The lanes a backend serves in words: "large work", "large and small work", or that it serves none. */
export const lanes = (route: readonly string[]): string =>
  route.length === 0 ? "in no lane" : `${route.map((r) => LANE[r] ?? r).join(" and ")} work`;

/**
 * The wiring as a graph, from what the agent says about itself. Callers stand left of the agent, what it needs on its right;
 * a backend of the private kind hangs off llm-worker and every other off the agent, because that is the claim the page is for.
 * Children of a node drawn with the queue glyph are its queues (the llm-worker's and the GitOps path's); those of Postgres and
 * Redis are tables and keys, which the pane lists and the map does not draw. A queue both paths share has one id on the
 * agent's side and so is ONE node with two edges into it.
 */
export function buildGraph(t: Topology): TopoGraph {
  const nodes: TopoNode[] = [];
  const edges: TopoEdge[] = [];
  const seen = new Set<string>();
  const put = (n: Omit<TopoNode, "id">, want: string): string => {
    let id = want;
    for (let i = 2; seen.has(id); i++) id = `${want}-${i}`;
    seen.add(id);
    nodes.push({ ...n, id });
    return id;
  };
  const off = (id: string) => !nodes.find((n) => n.id === id)!.configured;
  const link = (source: string, target: string, off: boolean) => edges.push({ id: `${source}>${target}`, source, target, off });

  const agent = put({ kind: "agent", title: "nightjar", sub: `provider ${t.provider}`, icon: "agent", configured: true, source: { type: "agent", provider: t.provider } }, AGENT_ID);
  t.inbound.forEach((n, i) => { const id = put(fromNode("inbound", n), `in-${i}`); link(id, agent, !n.configured); });

  const outs = t.outbound.map((n, i) => put(fromNode("outbound", n), n.id ? (ALIAS[n.id] ?? n.id) : `out-${i}`));
  outs.forEach((id) => link(agent, id, off(id)));
  // An llm-worker the agent did not name falls back to the agent: wrong but visible, rather than an edge left out.
  const worker = seen.has(WORKER_ID) ? WORKER_ID : agent;

  t.outbound.forEach((n, i) => {
    if (n.icon !== "queue") return;
    n.children.forEach((c, j) => {
      const want = c.id ? `queue-${c.id}` : `queue-${outs[i]}-${j}`;
      const id = seen.has(want) ? want : put({ kind: "queue", title: c.label, sub: c.detail, icon: "queue", configured: n.configured, source: { type: "queue", child: c, parent: n } }, want);
      link(outs[i]!, id, !n.configured);
    });
  });

  // The router's backends, else the one client of a provider that has no registry.
  t.backends.forEach((b) => {
    const id = put({ kind: "backend", title: b.name, sub: `${b.model}, ${lanes(b.route)}`, icon: "chip", configured: true, source: { type: "backend", backend: b } }, `backend:${b.name}`);
    link(b.via_worker ? worker : agent, id, false);
  });
  if (t.backends.length === 0 && t.active_client) {
    const c = t.active_client;
    const id = put(fromNode("outbound", c), "client");
    // "private-llm" is the kind the worker serves: the agent's own name for it.
    link(t.provider === "private-llm" ? worker : agent, id, !c.configured);
  }
  // Reading order, left to right: the same as the order a keyboard visits the map in and the list under it follows.
  const rank = (n: TopoNode) => ["inbound", "agent", "outbound", "backend", "queue"].indexOf(n.kind);
  return { nodes: nodes.toSorted((a, b) => rank(a) - rank(b)), edges };
}

function fromNode(kind: "inbound" | "outbound", n: ApiNode): Omit<TopoNode, "id"> {
  return { kind, title: n.label, sub: n.configured ? n.detail : null, icon: n.icon, configured: n.configured, source: { type: "node", node: n } };
}

/** What the agent depends on: the things it reaches out to (not what calls it, not the queues between), and how many of them have no configuration. */
export function depends(g: TopoGraph): { total: number; off: number } {
  const things = g.nodes.filter((n) => n.kind === "outbound" || n.kind === "backend");
  return { total: things.length, off: things.filter((n) => !n.configured).length };
}
