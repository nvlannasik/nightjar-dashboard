import { describe, expect, it } from "vitest";
import { inventory, inventoryBig, model, ns, shop, wl } from "../test/cluster";
import type { Git } from "../pages/cluster/facts";
import { buildClusterGraph } from "./cluster-graph";

const read: Git = { state: "read", model };
const g = buildClusterGraph(shop, read);
const node = (id: string) => g.nodes.find((n) => n.id === id)!;
const edges = () => g.edges.map((e) => `${e.source}>${e.target}`).sort();

describe("the graph of one namespace", () => {
  it("has a lane for each kind and a row for each workload, in the order the namespace lists them", () => {
    expect(g.nodes.filter((n) => n.lane === "workload").map((n) => n.title)).toEqual(["storefront", "checkout-gateway", "orders-api", "settlement-worker", "debug-shell", "nightly-report"]);
    expect(g.nodes.filter((n) => n.lane === "workload").map((n) => n.row)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(node("host/shop.example")).toMatchObject({ lane: "host", row: 0, sub: "storefront" });
  });

  it("draws only relations the API states: ingress to service, service to the workloads it serves, workload to what declares it", () => {
    expect(edges()).toEqual([
      "wl/Deployment/checkout-gateway>decl/Deployment/checkout-gateway",
      "host/shop.example>svc/storefront",
      "svc/checkout-gateway>wl/Deployment/checkout-gateway",
      "svc/orders-api>wl/Deployment/orders-api",
      "svc/storefront>wl/Deployment/storefront",
      "wl/CronJob/nightly-report>decl/CronJob/nightly-report",
      "wl/Deployment/debug-shell>decl/Deployment/debug-shell",
      "wl/Deployment/orders-api>decl/Deployment/orders-api",
      "wl/Deployment/settlement-worker>decl/Deployment/settlement-worker",
      "wl/Deployment/storefront>decl/Deployment/storefront",
    ].sort());
  });

  it("nothing is read off a name: a service that serves a workload of another name draws no edge to a similar one", () => {
    const n = ns("a", [wl("web", 1, 1, "i:1"), wl("web-2", 1, 1, "i:1")], [{ name: "web", type: "ClusterIP", ports: ["80/TCP"], serves: [] }]);
    expect(buildClusterGraph(n, read).edges.filter((e) => e.source.startsWith("svc/"))).toEqual([]);
  });

  it("a workload that is short and a release that drifted are marked, and what is not managed by Flux or Helm is dashed", () => {
    expect(node("wl/Deployment/orders-api").tone).toBe("warn");
    expect(node("decl/Deployment/orders-api")).toMatchObject({ tone: "warn", title: "Git", sub: "drifted" });
    expect(node("decl/Deployment/storefront")).toMatchObject({ tone: null, sub: "in step" });
    expect(node("decl/Deployment/debug-shell")).toMatchObject({ tone: "off", title: "not managed", sub: "by Flux or Helm" });
    expect(g.edges.find((e) => e.target === "decl/Deployment/debug-shell")!.off).toBe(true);
    expect(g.edges.find((e) => e.target === "decl/Deployment/storefront")!.off).toBe(false);
  });

  it("a workload that wants pods and nobody counted is hatched, one that is idle is not marked", () => {
    const n = ns("a", [wl("u", null, 2, "i:1"), wl("i", 0, 0, "i:1"), wl("s", 0, 2, "i:1")]);
    const tones = Object.fromEntries(buildClusterGraph(n, read).nodes.filter((x) => x.lane === "workload").map((x) => [x.title, x.tone]));
    expect(tones).toEqual({ u: "hatch", i: null, s: "warn" });
  });

  it("says what is not known about Git in four different words", () => {
    const sub = (git: Git) => buildClusterGraph(shop, git).nodes.find((n) => n.id === "decl/Deployment/settlement-worker")!.sub;
    expect(sub(read)).toBe("not found");
    expect(sub({ state: "reading", model: null })).toBe("reading");
    expect(sub({ state: "unread", model: null })).toBe("not read");
  });

  it("a workload is a link to its row, a host to its address, and a service is no link", () => {
    expect(node("wl/Deployment/orders-api").link).toEqual({ anchor: "w-Deployment-orders-api" });
    expect(node("host/shop.example").link).toEqual({ href: "https://shop.example/" });
    expect(node("svc/storefront").link).toBeNull();
  });

  it("an address that is not a host name is no link: any host, a wildcard, something that is not http", () => {
    const n = ns("a", [wl("x", 1, 1, "i:1")], [{ name: "s", type: "ClusterIP", ports: [], serves: ["x"] }], [
      { name: "i", hosts: ["*"], backends: [{ host: "*", service: "s" }, { host: "*.wild.example", service: "s" }, { host: "javascript:alert(1)//", service: "s" }] },
    ]);
    const hosts = buildClusterGraph(n, read).nodes.filter((x) => x.lane === "host");
    expect(hosts.map((h) => [h.title, h.link])).toEqual([["any host", null], ["*.wild.example", null], ["javascript:alert(1)//", null]]);
  });

  it("a service with no workload and a workload with no service still stand, and no host is drawn without a service of the namespace", () => {
    const n = ns("a", [wl("x", 1, 1, "i:1")], [{ name: "orphan", type: "ClusterIP", ports: [], serves: [] }],
      [{ name: "i", hosts: ["h.example"], backends: [{ host: "h.example", service: "elsewhere" }, { host: "o.example", service: "orphan" }] }]);
    const out = buildClusterGraph(n, read);
    expect(out.nodes.map((x) => x.id).sort()).toEqual(["decl/Deployment/x", "host/o.example", "svc/orphan", "wl/Deployment/x"]);
    expect(out.nodes.find((x) => x.id === "svc/orphan")!.row).toBe(1);
    expect(out.nodes.find((x) => x.id === "svc/orphan")!.sub).toBe("no port");
  });

  it("two services of one workload stand on consecutive rows and push the next workload down", () => {
    const n = ns("a", [wl("x", 1, 1, "i:1"), wl("y", 1, 1, "i:1")], ["s1", "s2"].map((s) => ({ name: s, type: "ClusterIP", ports: ["80/TCP"], serves: ["x"] })));
    const rows = Object.fromEntries(buildClusterGraph(n, read).nodes.map((x) => [x.id, x.row]));
    expect([rows["wl/Deployment/x"], rows["svc/s1"], rows["svc/s2"], rows["wl/Deployment/y"]]).toEqual([0, 0, 1, 2]);
  });

  it("no two cards of a lane share a row, whatever the shape: 0 to 3 services, each with 0 to 3 hosts, among 10 workloads", () => {
    for (let services = 0; services <= 3; services++) for (let hosts = 0; hosts <= 3; hosts++) for (const at of [0, 4, 9]) {
      const ws = Array.from({ length: 10 }, (_, i) => wl(`w${i}`, 1, 1, "i:1"));
      const svcs = Array.from({ length: services }, (_, i) => ({ name: `s${i}`, type: "ClusterIP", ports: ["80/TCP"], serves: [`w${at}`] }));
      const ingresses = svcs.map((x, i) => ({ name: `i${i}`, hosts: [], backends: Array.from({ length: hosts }, (_, k) => ({ host: `h${i}-${k}.example`, service: x.name })) }));
      const out = buildClusterGraph(ns("a", ws, svcs, ingresses), read);
      const seen = new Set<string>();
      for (const n of out.nodes) {
        expect(seen.has(`${n.lane}/${n.row}`), `${services} services, ${hosts} hosts, at ${at}: ${n.id} on row ${n.row}`).toBe(false);
        seen.add(`${n.lane}/${n.row}`);
      }
    }
  });

  it("says what it leaves out, with the count and the kind, only what there is", () => {
    expect(g.left).toEqual(["2 calls between workloads"]);
    const n = ns("a", [wl("x", 1, 1, "i:1")], [{ name: "s", type: "ClusterIP", ports: [], serves: ["x"] }], [
      { name: "i", hosts: ["bare.example", "bare2.example", "ok.example"], backends: [{ host: "ok.example", service: "s" }, { host: "far.example", service: "elsewhere" }] },
    ]);
    expect(buildClusterGraph(n, { state: "unread", model: null }).left).toEqual(["1 address whose service is not in this namespace", "2 addresses with no service"]);
    const m = { ...model, edges: [{ from: "wl/a/x", to: "wl/a/y", kind: "depends", certainty: "configured", role: null, evidence: [] }, { from: "wl/other/x", to: "wl/a/y", kind: "calls", certainty: "observed", role: null, evidence: [] }] };
    expect(buildClusterGraph(n, { state: "read", model: m }).left.at(-1)).toBe("1 dependency of a workload");
  });

  it("a namespace of 30 workloads has 30 rows with every id once", () => {
    const big = buildClusterGraph(inventoryBig.namespaces.find((x) => x.name === "batch")!, read);
    expect(big.nodes.filter((x) => x.lane === "workload")).toHaveLength(30);
    expect(new Set(big.nodes.map((x) => x.id)).size).toBe(big.nodes.length);
  });

  it("a namespace with nothing in it has nothing", () => {
    expect(buildClusterGraph(inventory.namespaces.find((x) => x.name === "sandbox")!, read)).toEqual({ nodes: [], edges: [], left: [] });
  });
});
