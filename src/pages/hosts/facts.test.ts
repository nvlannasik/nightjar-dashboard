import { describe, expect, it } from "vitest";
import { fleet, fleetReal } from "../../test/hosts";
import { blockMi, byAttention, fleetHeadline, flagWords, fmtMi, k8sWords, memoryHot, needsLook, otherUnread, scopeOf, whereOf, type Card } from "./facts";

const cards = [...fleet.clusters.flatMap((g) => g.cards), ...fleet.standalone];
const by = (id: string): Card => cards.find((c) => c.id === id)!;

describe("memory in words", () => {
  it("is Mi under a gibibyte and Gi above, with the thousands apart", () => {
    expect([154, 1023, 1024, 1839, 4980, 0].map(fmtMi)).toEqual(["154 Mi", "1,023 Mi", "1.0 Gi", "1.8 Gi", "4.9 Gi", "0 Mi"]);
    // rounded first: never "1,024 Mi"
    expect(fmtMi(1023.6)).toBe("1.0 Gi");
  });
});

describe("the headline of the fleet", () => {
  const h = (c: Card[], g = fleet.clusters) => fleetHeadline(c, g);
  it("counts what needs a look and names the cluster that did not answer", () => {
    expect(h(cards)).toBe("Four of seven hosts need a look, and stg did not answer");
  });
  it("says it is fine only when every host is, and then says 'but' for a cluster not read", () => {
    const fine = cards.filter((c) => c.flags.length === 0);
    expect(h(fine, [])).toBe("All three hosts are fine");
    expect(h(fine, fleet.clusters)).toBe("All three hosts are fine, but stg did not answer");
  });
  it("one host, all of them, none", () => {
    expect(h([by("node-b")], [])).toBe("One host needs a look");
    expect(h([by("node-b"), by("node-e")], [])).toBe("All two hosts need a look");
    expect(h([], [])).toBe("No host is known yet");
    expect(h([], [fleet.clusters[1]!])).toBe("No host is known yet, and stg did not answer");
    expect(h([by("node-a")], [])).toBe("The one host is fine");
  });
  it("names two clusters that did not answer", () => {
    const g = (name: string) => ({ ...fleet.clusters[1]!, name });
    expect(h(cards, [g("stg"), g("prd")])).toMatch(/, and stg and prd did not answer$/);
  });
});

describe("a tone this page does not know", () => {
  it("needs a look, and is never fine", () => {
    const odd = { ...by("node-a"), flags: [{ text: "from a newer agent", tone: "severe" as never }] };
    expect(needsLook(odd)).toBe(true);
    expect(needsLook({ ...odd, flags: [{ text: "x", tone: "ok" }, { text: "y", tone: "" }] })).toBe(false);
    expect(fleetHeadline([odd], [])).toBe("One host needs a look");
  });
});

describe("what is hot", () => {
  it("is critical about memory by the fields, not by the text: pressure, the pods' room, the host's own", () => {
    expect(memoryHot(by("node-b"))).toBe(true);
    expect(memoryHot(by("node-a"))).toBe(false);
    // a critical disk is not a hot memory
    expect(memoryHot(by("vm-backup"))).toBe(false);
    expect(memoryHot({ ...by("node-a"), host: { ...by("node-a").host!, available_mi: 99 } })).toBe(true);
    expect(memoryHot(by("node-e"))).toBe(false);
    // the kubelet's word alone, with room in the pods and on the host
    expect(memoryHot({ ...by("node-a"), k8s: { ...by("node-a").k8s!, pressure: ["MemoryPressure"] } })).toBe(true);
    expect(memoryHot({ ...by("node-a"), k8s: { ...by("node-a").k8s!, pressure: ["DiskPressure"] } })).toBe(false);
  });
});

describe("the blocks", () => {
  it("are 256 Mi, doubled until the largest host has at most 40", () => {
    expect(blockMi([1839, 7802])).toBe(256);
    expect(blockMi([10_240])).toBe(256);
    expect(blockMi([10_600])).toBe(512);
    expect(blockMi([64_000, 1024])).toBe(2048);
    expect(blockMi([])).toBe(256);
  });
});

describe("what is shown", () => {
  it("a group is a cluster, the machines, or all; a name nobody has is all", () => {
    expect(scopeOf(fleet, null).cards).toHaveLength(7);
    expect(scopeOf(fleet, "dev").cards.map((c) => c.id)).toEqual(["node-b", "node-e", "node-a", "node-c", "node-d"]);
    expect(scopeOf(fleet, "stg").cards).toEqual([]);
    expect(scopeOf(fleet, "standalone").cards.map((c) => c.id)).toEqual(["vm-backup", "vm-build"]);
    expect(scopeOf(fleet, "gone")).toMatchObject({ group: null });
    expect(scopeOf(fleet, "gone").cards).toHaveLength(7);
  });
  it("those that need a look come first, the critical before the warning", () => {
    expect(byAttention(cards).map((c) => c.id)).toEqual(["node-b", "vm-backup", "node-e", "vm-build", "node-a", "node-c", "node-d"]);
  });
  it("the lines that the panel of a cluster not read already says are not said again", () => {
    expect(otherUnread(["stg: did not answer within 12s", "dev: k8s_node_pods node-b: timed out"], fleet.clusters)).toEqual(["dev: k8s_node_pods node-b: timed out"]);
    // a cluster that is reachable never had its line said by a panel
    expect(otherUnread(["dev: x"], [{ ...fleet.clusters[0]!, note: "x" }])).toEqual(["dev: x"]);
  });
});

describe("the words of a flag", () => {
  it("speaks the ones it knows and passes the others on as they came", () => {
    expect(flagWords("pods 88Mi from allocatable")).toBe("Its pods leave 88 Mi, and the kubelet asks for 100 Mi.");
    expect(flagWords("root disk 90%")).toBe("The root disk is 90% full.");
    expect(flagWords("snapshot 5400s old")).toBe("Its last report is 1 hour old.");
    expect(flagWords("a flag of a newer agent")).toBe("a flag of a newer agent");
  });
});

describe("what Kubernetes says", () => {
  const node = (k: Partial<NonNullable<Card["k8s"]>>): Card => ({ ...by("node-a"), k8s: { ready: "True", pressure: [], cordoned: false, taints: [], ...k } });
  it("Ready, MemoryPressure, Ready and closed, not ready", () => {
    expect(k8sWords(node({}), true)).toBe("Ready");
    expect(k8sWords(node({ pressure: ["MemoryPressure"] }), true)).toBe("MemoryPressure");
    expect(k8sWords(node({ cordoned: true }), true)).toBe("Ready, closed for new pods");
    expect(k8sWords(node({ ready: "False" }), true)).toBe("not ready");
    expect(k8sWords(node({ ready: "False", pressure: ["MemoryPressure"], cordoned: true }), true)).toBe("not ready, MemoryPressure, closed for new pods");
    expect(k8sWords(node({ ready: null }), true)).toBe("readiness not known");
    expect(k8sWords(node({ ready: "Weird" }), true)).toBe("not ready (Weird)");
  });
  it("a host Kubernetes does not list is not 'not ready'", () => {
    expect(k8sWords({ ...by("node-a"), k8s: null }, true)).toBe("Kubernetes does not list it");
    expect(k8sWords({ ...by("node-a"), k8s: null }, false)).toBe("not read");
  });
});

it("where a host is", () => {
  expect(whereOf(by("node-b"))).toBe("dev, control plane");
  expect(whereOf(by("node-d"))).toBe("dev, worker");
  expect(whereOf(by("vm-backup"))).toBe("standalone");
  expect(whereOf(fleetReal.clusters[0]!.cards[1]!)).toBe("dev, worker");
});
