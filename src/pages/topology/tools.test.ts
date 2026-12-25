import { describe, expect, it } from "vitest";
import { topology, topologyReal } from "../../test/topology";
import { familiesOf, find, labelOf, matchNote, size, split, toolsNote } from "./tools";

const fams = familiesOf(topology.capabilities);

describe("families", () => {
  it("each splits into what it reads and what it changes, in the words of the design", () => {
    expect(fams.map((f) => [f.label, split(f), size(f)])).toEqual([
      ["Kubernetes", "10 read, 8 change", "18 tools"], ["Loki", "read only", "3 tools"], ["The agent's own", "2 read, 1 changes", "3 tools"],
      ["Prometheus", "read only", "2 tools"], ["Alertmanager", "read only", "1 tool"],
    ]);
    expect(split({ ...fams[0]!, reads: 0, writes: 3 })).toBe("3 change");
  });

  it("a prefix this page has no name for is shown as it came", () => {
    expect(labelOf("loki")).toBe("Loki");
    expect(labelOf("tracing")).toBe("Tracing");
    expect(labelOf("x_y")).toBe("X_y");
  });

  it("the note says how many tools and how many can change something, or that none can", () => {
    expect(toolsNote(fams)).toBe("27 tools, 9 can change something");
    expect(toolsNote(fams.filter((f) => f.writes === 0))).toBe("6 tools, all read only");
    expect(toolsNote(familiesOf(topologyReal.capabilities))).toBe("70 tools, 12 can change something");
  });
});

describe("find", () => {
  it("empty or blank is everything", () => {
    expect(find(fams, "").map((m) => m.tools.length)).toEqual([18, 3, 3, 2, 1]);
    expect(find(fams, "   ")).toHaveLength(5);
  });

  it("a family's name keeps all its tools; a tool's name or sentence keeps only that tool", () => {
    expect(find(fams, "loki")).toHaveLength(1);
    expect(find(fams, "LOKI")[0]!.tools).toHaveLength(3);
    expect(find(fams, "kubernetes")[0]!.tools).toHaveLength(18);
    const rollout = find(fams, "rollout_undo");
    expect([rollout.length, rollout[0]!.name, rollout[0]!.tools.map((t) => t.name)]).toEqual([1, "k8s", ["k8s_rollout_undo"]]);
    expect(find(fams, "restarts one systemd")[0]!.tools.map((t) => t.name)).toEqual(["vm_restart"]);
  });

  it("what is left counts itself: the tools shown, and how many of them change something", () => {
    const one = find(fams, "rollout_undo");
    expect([split(one[0]!), size(one[0]!), toolsNote(one)]).toEqual(["1 changes", "1 tool", "1 tool, 1 can change something"]);
    expect(toolsNote(find(fams, "list_"))).toBe("4 tools, all read only");
  });

  it("what a search says aloud is the match and what can change", () => {
    expect(matchNote(find(fams, "list_"))).toBe("4 tools match, all read only.");
    expect(matchNote(find(fams, "rollout"))).toBe("1 tool matches, 1 can change something.");
    expect(matchNote(find(fams, "k8s_"))).toBe("18 tools match, 8 can change something.");
  });

  it("nothing matches nothing", () => {
    expect(find(fams, "zzz")).toEqual([]);
  });
});
