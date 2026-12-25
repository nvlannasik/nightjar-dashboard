import { describe, expect, it } from "vitest";
import { topology, topologyLong, topologyReal } from "../test/topology";
import { glyph } from "./icons";
import { buildGraph } from "./topology-graph";

describe("glyph", () => {
  it("draws every icon the agent names, and the kinds it leaves unnamed", () => {
    const named = new Set([topology, topologyReal, topologyLong].flatMap((t) => buildGraph(t).nodes.map((n) => n.icon)));
    for (const name of named) if (name !== null) expect(glyph(name), String(name)).not.toBe("box");
    expect(glyph("chat")).toBe("thread");
  });

  it("a name it has never seen, or none, is a box", () => {
    expect([glyph("rocket"), glyph(null), glyph("")]).toEqual(["box", "box", "box"]);
  });
});
