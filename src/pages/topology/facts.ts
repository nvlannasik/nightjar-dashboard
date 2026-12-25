import { count } from "../../lib/words";
import { MCP_ID, WORKER_ID, depends, lanes, type ApiChild, type Topology, type TopoGraph, type TopoNode } from "../../maps/topology-graph";

/**
 * The sentence over the map: how many things the agent reaches out to, and how many have no configuration. What could not be read
 * (the backends, the tool list) is said in the same form, and with either unread the count of what is set up is not a claim to make.
 */
export function headline(g: TopoGraph, toolsError: string | null, registryError: string | null = null): string {
  const { total, off } = depends(g);
  const num = (n: number) => count(n).toLowerCase();
  const first = total === 0 ? "The agent has no dependencies listed." : `The agent depends on ${total === 1 ? "one thing" : `${num(total)} things`}.`;
  const unread = [registryError !== null && "its models", toolsError !== null && "its tool list"].filter((x): x is string => !!x);
  const second = total === 0 ? "" : total === 1 ? (off ? " It is not set up." : unread.length ? "" : " It is set up.")
    : off === 0 ? (unread.length ? "" : " All are set up.") : off === 1 ? " One is not set up." : ` ${count(off)} are not set up.`;
  if (unread.length === 0) return `${first}${second}`;
  // "…five things, and its models could not be read." The unread part joins the first sentence; what is not set up follows it.
  return `${first.replace(/\.$/, "")}, and ${unread.join(" and ")} could not be read.${second}`;
}

export type Row = { k: string; v: string; mono?: boolean };
export type Pane = {
  title: string; icon: string | null; what: string | null; rows: Row[];
  /** What the node holds (a table, a key): the agent's own list, shown as it came. */
  holds: ApiChild[];
  /** "If it stops" while it is set up, "Without it" while it is not. */
  stopsHeading: string; stops: string[];
};

// Which kind of thing a node is, for the sentence that is true of that kind. By what the agent says of it and not by its name:
// the two it gives an id (the worker, the MCP server), else the glyph it chose for it. A node this does not know gets only the agent's own words.
const kindOf = (n: TopoNode): string => {
  if (n.source.type === "agent") return "agent";
  if (n.source.type === "backend") return n.source.backend.via_worker ? "private-backend" : "direct-backend";
  if (n.source.type === "queue") return "queue-node";
  if (n.id === "client") return "client";
  if (n.id === WORKER_ID || n.id === MCP_ID) return n.id;
  // the GitOps path is the one queue-glyph node the agent gives no id
  return n.icon === "queue" ? "gitops" : (n.icon ?? "");
};

// Each sentence below names the code that makes it true (the Go agent, internal/agent/...), and says nothing past it.
const WHAT: Record<string, string> = {
  // topology/topology.go inbound(): "The Go agent has Socket Mode only"
  chat: "Where people ask the agent things: it connects out to Slack over a socket (Socket Mode).",
  // topology.go inbound(): detail "POST /alert on :port", meta "webhook token"
  bell: "Alertmanager sends the agent its alerts by webhook.",
  // topology.go outbound(): "Postgres (incident memory)"; stores.go: tables from the embedded migrations
  db: "The agent's incident memory. The tables below are what the agent keeps in it.",
  // topology.go outbound(): "Redis (conversation memory)"; stores.go RedisKeys
  cache: "The agent's conversation memory. The keys below are what the agent keeps in it.",
  // llm/backend/private.go: a request on a queue, the answer on the response queue (topology.go requestQueues)
  [WORKER_ID]: "Where the agent sends the calls of its private backends: as messages on a queue, with the answer back on the response queue.",
  // topology.go outbound(): the queues it lists, whoever uses them
  "worker-queues": "The llm-worker's queues: requests go out on a request queue, and answers come back on the response queue.",
  // gitops/client.go: a client for the pull-request flow, nil when remediation is off
  gitops: "GitOps remediation: the agent asks for a change to be made as a pull request.",
  // api/topology.go: capabilities are the tool list the agent was handed
  [MCP_ID]: "The tool server. The tools it offers, below, are what the agent can read and change.",
  // topology.go activeClient(): the one client of a provider that has no registry
  client: "The one model the agent calls: this agent has no registry of backends.",
  "private-backend": "A model in the private network, reached through llm-worker over SQS.",
  "direct-backend": "A model the agent calls directly.",
  agent: "The agent itself. What calls it stands on its left on the map, what it needs on its right.",
};

// app/health.go: one check each for mcp, postgres (with incident memory) and redis (with that backend); 503 when one is down
const health = (what: string) => `The agent's health check answers 503 while ${what} does not answer.`;
const FAILOVER = [
  "A call that fails goes on to the next backend of its lane, if there is one.",
  "Small work may go on to a large-work backend. Large work may go down to a small-work one, only when every large-work backend failed on credit or a refused key.",
  "A backend that fails again and again is set aside for a while.",
];

/** What happens without it, by kind and by whether it is set up. Only what the code says: a kind with nothing here says nothing. */
const STOPS: Record<string, { on: string[]; off: string[] }> = {
  // nothing about stopping is provable for Slack: the one health fact is about the start, and stands as a row (rowsOf)
  chat: { on: [], off: [] },
  // app/build.go openPool, app/loops.go (the verification poller runs only with incident memory)
  db: { on: [health("Postgres")], off: ["Incident memory is off, and the agent does not run its verification poller."] },
  // topology.go: detail "in-memory (no Redis)" when the backend is not redis
  cache: { on: [health("Redis")], off: ["The agent keeps its conversations in its own memory."] },
  // llm/backend/private.go: "SQS LLM timeout after Nms"; llm/router.go: the next backend is asked
  [WORKER_ID]: { on: ["A call to a private backend that gets no answer fails with a timeout, and goes on to the next backend of its lane, if there is one."], off: ["Nothing is sent to it: no backend is a private one, and GitOps does not use it."] },
  // gitops/client.go: "an error is a lost or failed request, never retried here"; nil client when remediation is off
  gitops: { on: ["A request that fails or gets no answer is an error. The agent does not send it again."], off: ["GitOps remediation is off."] },
  // execute.go: a failed call is handed to the model as "Error: ..."; hosts/source.go Load; api/clusters.go readInventory
  // the same queues with nothing private routed through them (only GitOps uses the worker): no sentence about private backends
  "worker-queues": { on: [], off: ["Nothing is sent to it: no backend is a private one, and GitOps does not use it."] },
  [MCP_ID]: {
    on: ["A tool call that fails is handed back to the model as an error.", health("the tool server"), "Hosts and Cluster cannot read the clusters, and say what they could not read."],
    off: [],
  },
  "private-backend": { on: FAILOVER, off: [] },
  "direct-backend": { on: FAILOVER, off: [] },
  client: { on: ["There is no other backend for the agent to go on to."], off: [] },
};

const kv = (k: string, v: string | null | undefined, mono = false): Row[] => (v ? [{ k, v, mono }] : []);

function rowsOf(n: TopoNode, t: Topology, g: TopoGraph): Row[] {
  const s = n.source;
  const kind = kindOf(n);
  if (s.type === "agent") return kv("Provider", s.provider);
  if (s.type === "backend") {
    const b = s.backend;
    return [...kv("Kind", b.kind), ...kv("Model", b.model, true), ...kv("Serves", lanes(b.route)), ...kv("Address", b.endpoint, true)];
  }
  if (s.type === "queue") {
    const users = g.edges.filter((e) => e.target === n.id).map((e) => g.nodes.find((x) => x.id === e.source)?.title).filter((x): x is string => !!x);
    return [...kv("Queue", s.child.label, true), ...kv("Used by", users.join(", "))];
  }
  const node = s.node;
  const rows = [...kv("Address", n.configured ? node.detail : "not set up", n.configured), ...kv("Settings", node.meta)];
  if (kind === MCP_ID) {
    const all = t.capabilities.flatMap((c) => c.tools);
    return [...rows, ...kv("Tools", t.tools_error !== null ? "could not be read" : `${all.length}, ${all.filter((x) => x.write).length} can change something`),
      ...kv("Tool list", "read when the agent connected to it")];
  }
  // app/health.go: the Slack check is there only until the socket has connected once, "never reset by a later drop": a fact of the start
  if (kind === "chat") return [...rows, ...kv("At start", "Not counted ready until the socket has connected once. A drop after that does not change it.")];
  return rows;
}

/** A Settings row that repeats the Address (a stdio server's are both "stdio") is said once; any other row stays. */
const once = (rows: Row[]): Row[] => {
  const address = rows.find((r) => r.k === "Address")?.v;
  return rows.filter((r) => !(r.k === "Settings" && r.v === address));
};

/** What the pane says about the node the address names. */
export function paneOf(n: TopoNode, t: Topology, g: TopoGraph): Pane {
  let kind = kindOf(n);
  // the worker's pane speaks of private backends only when one is routed through it
  if (kind === WORKER_ID && !g.edges.some((e) => e.source === n.id && ["backend", "outbound"].includes(g.nodes.find((x) => x.id === e.target)?.kind ?? ""))) kind = "worker-queues";
  const stops = STOPS[kind];
  const set = n.configured;
  const s = n.source;
  return {
    title: n.title, icon: n.icon, what: s.type === "queue" ? queueWhat(s.child) : (WHAT[kind] ?? null),
    rows: once(rowsOf(n, t, g)), holds: s.type === "node" && (n.icon === "db" || n.icon === "cache") ? s.node.children : [],
    stopsHeading: set ? "If it stops" : "Without it", stops: (set ? stops?.on : stops?.off) ?? [],
  };
}

// A queue says what it is in the agent's own words (topology.go: "requests out — ...", "responses in, routed by requestId").
const queueWhat = (c: ApiChild): string | null => (c.detail ? c.detail.charAt(0).toUpperCase() + c.detail.slice(1) + "." : null);
