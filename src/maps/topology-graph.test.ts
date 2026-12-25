import { describe, expect, it } from "vitest";
import { topology, topologyLong, topologyReal } from "../test/topology";
import { AGENT_ID, MCP_ID, WORKER_ID, buildGraph, depends, lanes } from "./topology-graph";

const ids = (g: ReturnType<typeof buildGraph>, kind: string) => g.nodes.filter((n) => n.kind === kind).map((n) => n.id);
const into = (g: ReturnType<typeof buildGraph>, id: string) => g.edges.filter((e) => e.target === id).map((e) => e.source);

describe("buildGraph", () => {
  const g = buildGraph(topology);

  it("callers go into the agent and what it needs comes out of it", () => {
    expect(ids(g, "inbound")).toEqual(["in-0", "in-1"]);
    for (const id of ids(g, "inbound")) expect(g.edges.some((e) => e.source === id && e.target === AGENT_ID)).toBe(true);
    for (const id of ids(g, "outbound")) expect(into(g, id)).toEqual([AGENT_ID]);
  });

  it("the agent gives the two named nodes their ids, the others are by place", () => {
    expect(ids(g, "outbound")).toEqual(["out-0", "out-1", WORKER_ID, "out-3", MCP_ID]);
  });

  it("a private backend hangs off llm-worker and every other off the agent", () => {
    expect(into(g, "backend:heavy-a")).toEqual([WORKER_ID]);
    expect(into(g, "backend:light-a")).toEqual([AGENT_ID]);
  });

  it("the shared response queue is one node with two edges into it", () => {
    const queues = g.nodes.filter((n) => n.kind === "queue");
    expect(queues.map((q) => q.title).sort()).toEqual(["shop-gitops-request.fifo", "shop-llm-request.fifo", "shop-llm-response.fifo"]);
    expect(into(g, "queue-sqs-response").sort()).toEqual(["out-3", WORKER_ID]);
  });

  it("two queues that happen to be spelled alike are two nodes (sharing is declared, never inferred)", () => {
    const twin = { ...topology, outbound: topology.outbound.map((n) => (n.icon === "queue" ? { ...n, children: n.children.map((c) => ({ ...c, id: null, label: "same.fifo" })) } : n)) };
    expect(buildGraph(twin).nodes.filter((n) => n.kind === "queue")).toHaveLength(4);
  });

  it("the tables and keys of Postgres and Redis are in the pane, not nodes", () => {
    expect(g.nodes.some((n) => n.title === "incidents")).toBe(false);
  });

  it("a backend says the model and every lane it serves", () => {
    const sub = (id: string) => g.nodes.find((n) => n.id === id)!.sub;
    expect(sub("backend:heavy-a")).toBe("large-1, large work");
    expect(sub("backend:light-a")).toBe("small-1, small work");
    const long = buildGraph(topologyLong);
    expect(long.nodes.find((n) => n.id.startsWith("backend:a-backend"))!.sub).toBe("large-1, large and small work");
    expect(long.nodes.find((n) => n.id === "backend:own-queue")!.sub).toMatch(/, in no lane$/);
  });

  it("what is not set up has no line under its title and a dashed edge", () => {
    const gitops = g.nodes.find((n) => n.id === "out-3")!;
    expect([gitops.configured, gitops.sub]).toEqual([false, null]);
    expect(g.edges.find((e) => e.target === "out-3")!.off).toBe(true);
    expect(g.edges.find((e) => e.target === MCP_ID)!.off).toBe(false);
  });

  it("a queue of something that is not set up is not set up either", () => {
    const real = buildGraph(topologyReal);
    expect(real.nodes.filter((n) => n.kind === "queue").every((q) => !q.configured)).toBe(true);
  });

  it("an agent with no registry draws its one client where the backends would stand", () => {
    const real = buildGraph(topologyReal);
    const client = real.nodes.find((n) => n.id === "client")!;
    expect([client.kind, client.sub, into(real, "client")]).toEqual(["outbound", "claude-sonnet-4", [AGENT_ID]]);
    expect(ids(real, "backend")).toEqual([]);
    // the private kind is the one the worker serves
    expect(into(buildGraph({ ...topologyReal, provider: "private-llm" }), "client")).toEqual([WORKER_ID]);
  });

  it("with no llm-worker named, the edge falls back to the agent rather than going missing", () => {
    const bare = buildGraph({ ...topology, outbound: topology.outbound.filter((n) => n.id !== "llm-worker") });
    expect(into(bare, "backend:heavy-a")).toEqual([AGENT_ID]);
  });

  it("every edge joins two nodes that exist, and no id is used twice", () => {
    for (const x of [topology, topologyLong, topologyReal]) {
      const m = buildGraph(x);
      const set = new Set(m.nodes.map((n) => n.id));
      expect(set.size).toBe(m.nodes.length);
      for (const e of m.edges) expect([set.has(e.source), set.has(e.target)]).toEqual([true, true]);
    }
  });

  it("two backends of one name are two nodes", () => {
    const dup = buildGraph({ ...topology, backends: [topology.backends[0]!, topology.backends[0]!] });
    expect(ids(dup, "backend")).toEqual(["backend:heavy-a", "backend:heavy-a-2"]);
  });
});

describe("depends", () => {
  it("counts what the agent reaches out to, not its callers or the queues between", () => {
    expect(depends(buildGraph(topology))).toEqual({ total: 7, off: 1 });
    expect(depends(buildGraph(topologyReal))).toEqual({ total: 6, off: 2 });
  });
});

describe("lanes", () => {
  it("names each lane and says so when there is none", () => {
    expect([lanes(["heavy"]), lanes(["light"]), lanes(["heavy", "light"]), lanes([])]).toEqual(["large work", "small work", "large and small work", "in no lane"]);
  });
});
