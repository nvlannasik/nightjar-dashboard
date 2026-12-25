import { describe, expect, it } from "vitest";
import { buildGraph } from "../../maps/topology-graph";
import { topology, topologyLong, topologyNoTools, topologyReal } from "../../test/topology";
import { headline, paneOf } from "./facts";

const paneFor = (t: typeof topology, id: string) => {
  const g = buildGraph(t);
  return paneOf(g.nodes.find((n) => n.id === id)!, t, g);
};

describe("headline", () => {
  it("counts what the agent reaches out to, and says how many have no configuration", () => {
    expect(headline(buildGraph(topology), null)).toBe("The agent depends on seven things. One is not set up.");
    expect(headline(buildGraph(topologyReal), null)).toBe("The agent depends on six things. Two are not set up.");
  });

  it("all set up, one thing, none, and a tool list that could not be read", () => {
    const set = { ...topology, outbound: topology.outbound.map((n) => ({ ...n, configured: true })) };
    expect(headline(buildGraph(set), null)).toBe("The agent depends on seven things. All are set up.");
    const one = { ...topology, outbound: [], backends: [topology.backends[1]!] };
    expect(headline(buildGraph(one), null)).toBe("The agent depends on one thing. It is set up.");
    const off = { ...topology, outbound: [{ ...topology.outbound[3]! }], backends: [] };
    expect(headline(buildGraph(off), null)).toBe("The agent depends on one thing. It is not set up.");
    expect(headline(buildGraph({ ...topology, outbound: [], backends: [] }), null)).toBe("The agent has no dependencies listed.");
    expect(headline(buildGraph(topologyNoTools), "x")).toBe("The agent depends on six things. Four are not set up. The tool list could not be read.");
  });

  it("past ten the count is in digits, as everywhere", () => {
    const many = { ...topology, backends: Array.from({ length: 9 }, (_, i) => ({ ...topology.backends[1]!, name: `b${i}` })) };
    expect(headline(buildGraph(many), null)).toMatch(/^The agent depends on 14 things\. One is not set up\.$/);
  });
});

describe("paneOf", () => {
  it("the tool server: its words, its settings, what it offers, and what stops with it", () => {
    const p = paneFor(topology, "mcp");
    expect(p.title).toBe("devops-mcp-server");
    expect(p.rows.map((r) => [r.k, r.v])).toEqual([
      ["Address", "http://mcp:3000"], ["Settings", "http, auth token set"], ["Tools", "27, 9 can change something"], ["Tool list", "read when the agent connected to it"],
    ]);
    expect(p.stopsHeading).toBe("If it stops");
    expect(p.stops).toHaveLength(3);
  });

  it("with the tool list unread, the pane says so instead of a count of nothing", () => {
    const p = paneFor(topologyNoTools, "mcp");
    expect(p.rows.find((r) => r.k === "Tools")!.v).toBe("could not be read");
  });

  it("a backend says its lanes, and that a private one goes through the worker", () => {
    const heavy = paneFor(topology, "backend:heavy-a");
    expect(heavy.what).toMatch(/private network, reached through llm-worker/);
    expect(heavy.rows.map((r) => [r.k, r.v])).toEqual([["Kind", "private-llm"], ["Model", "large-1"], ["Serves", "large work"], ["Address", "via llm-worker (SQS)"]]);
    const direct = paneFor(topology, "backend:light-a");
    expect(direct.what).toBe("A model the agent calls directly.");
    expect(direct.rows.find((r) => r.k === "Address")!.v).toBe("https://api.example.test");
    expect(paneFor(topologyLong, "backend:own-queue").rows.find((r) => r.k === "Serves")!.v).toBe("in no lane");
  });

  it("the shared queue says who uses it, in the agent's own words", () => {
    const p = paneFor(topology, "queue-sqs-response");
    expect(p.what).toBe("Responses in, routed by requestId.");
    expect(p.rows.find((r) => r.k === "Used by")!.v).toBe("llm-worker (SQS), GitOps remediation (SQS)");
    expect(p.stops).toEqual([]);
  });

  it("Postgres and Redis hold what the agent lists; a node set up and one that is not stop differently", () => {
    expect(paneFor(topology, "out-0").holds.map((h) => h.label)).toContain("incidents");
    const off = paneFor(topologyNoTools, "out-1");
    expect([off.stopsHeading, off.stops, off.rows[0]]).toEqual(["Without it", ["The agent keeps its conversations in its own memory."], { k: "Address", v: "not set up", mono: false }]);
    expect(paneFor(topology, "out-3").stops).toEqual(["GitOps remediation is off."]);
  });

  it("an agent with no registry names its one client, and says there is no other", () => {
    const p = paneFor(topologyReal, "client");
    expect(p.what).toBe("The one model the agent calls: this agent has no registry of backends.");
    expect(p.stops).toEqual(["There is no other backend for the agent to go on to."]);
  });

  it("a node of a kind this page does not know gets the agent's own words and no sentence of ours", () => {
    const t = { ...topology, inbound: [{ ...topology.inbound[0]!, icon: "rocket", label: "Pager", detail: "queue pager-1" }] };
    const p = paneFor(t, "in-0");
    expect([p.what, p.stops, p.rows[0]!.v]).toEqual([null, [], "queue pager-1"]);
  });

  it("text from the record is passed on whole", () => {
    const long = "x".repeat(300);
    const t = { ...topology, outbound: topology.outbound.map((n) => (n.id === "devops-mcp-server" ? { ...n, meta: long } : n)) };
    expect(paneFor(t, "mcp").rows[1]!.v).toBe(long);
  });
});
