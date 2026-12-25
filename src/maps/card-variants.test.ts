import { describe, expect, it } from "vitest";
import { SIZE, cardClass } from "./card-variants";
import type { Kind } from "./topology-graph";

const KINDS: Kind[] = ["inbound", "agent", "outbound", "backend", "queue"];

describe("cardClass", () => {
  it("every card is a node, and only the agent is filled", () => {
    for (const kind of KINDS) expect(cardClass({ kind }).split(" ")).toEqual(kind === "agent" ? ["nj-node", "nj-node--me"] : ["nj-node"]);
  });

  it("state is a mark of its own, and each can stand with the others", () => {
    expect(cardClass({ kind: "outbound", off: true })).toBe("nj-node nj-node--off");
    expect(cardClass({ kind: "outbound", current: true })).toBe("nj-node nj-node--on");
    expect(cardClass({ kind: "agent", off: true, current: true })).toBe("nj-node nj-node--me nj-node--off nj-node--on");
  });
});

describe("SIZE", () => {
  it("has a box for every kind, tall enough for two lines and wide enough for a glyph and a word", () => {
    expect(Object.keys(SIZE).sort()).toEqual([...KINDS].sort());
    for (const { width, height } of Object.values(SIZE)) expect([height >= 48, width >= 180]).toEqual([true, true]);
  });
});
