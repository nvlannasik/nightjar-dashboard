import { describe, expect, it } from "vitest";
import { inventory, inventoryBig, model, modelNoRepo, ns, shop, wl } from "../test/cluster";
import { declared, headline, lede, noWorkloadLede, nsNote, podUnits, readyWords, runs, shortImage, stateOf, whenWords, type Git } from "./cluster";
import { pickNamespace } from "../pages/cluster/pick";

const read: Git = { state: "read", model };
const w = (name: string) => shop.workloads.find((x) => x.name === name)!;

describe("headline", () => {
  it("says how many of the workloads are ready, in words up to ten", () => {
    expect(headline(shop)).toBe("shop: four of five workloads are ready");
    expect(headline(ns("a", [wl("x", 1, 1, "i:1"), wl("y", 1, 1, "i:1"), wl("z", 1, 1, "i:1")]))).toBe("a: all three workloads are ready");
    expect(headline(ns("a", [wl("x", 1, 1, "i:1"), wl("y", 1, 1, "i:1")]))).toBe("a: both workloads are ready");
    expect(headline(ns("a", [wl("x", 1, 1, "i:1")]))).toBe("a: its one workload is ready");
    expect(headline(ns("a", [wl("x", 0, 1, "i:1")]))).toBe("a: its one workload is not ready");
    expect(headline(ns("a", [wl("x", 0, 1, "i:1"), wl("y", 0, 1, "i:1")]))).toBe("a: none of its two workloads is ready");
    expect(headline(ns("a", [wl("x", 1, 1, "i:1"), wl("y", 0, 1, "i:1"), wl("z", 0, 1, "i:1")]))).toBe("a: one of three workloads is ready");
    expect(headline(ns("sandbox", []))).toBe("sandbox: no workload of the kinds listed here");
  });
  it("counts only what wants pods: an uncounted one is said, one that is idle is not counted", () => {
    const sched = wl("c", null, null, "i:1", undefined, { kind: "CronJob", schedule: "0 1 * * *" });
    const four = [wl("a", 1, 1, "i:1"), wl("b", 1, 1, "i:1"), wl("c2", 1, 1, "i:1"), wl("d", 1, 1, "i:1")];
    expect(headline(ns("s", [...four, sched]))).toBe("s: all four workloads are ready");
    expect(headline(ns("s", [...four, wl("u", null, 2, "i:1")]))).toBe("s: four of five workloads are ready, one was not counted");
    expect(headline(ns("s", [wl("u", null, 2, "i:1"), wl("v", null, 1, "i:1")]))).toBe("s: none of its two workloads is ready, two were not counted");
    expect(headline(ns("s", [sched, wl("z", 0, 0, "i:1")]))).toBe("s: nothing is wanted now");
    expect(headline(ns("s", [wl("u", null, 2, "i:1")]))).toBe("s: its one workload was not counted");
    expect(headline(ns("s", [wl("a", 1, 1, "i:1"), wl("u", null, 2, "i:1")]))).toBe("s: one of two workloads is ready, one was not counted");
  });
  it("one function says which of four a workload is", () => {
    expect(["orders-api", "storefront", "nightly-report"].map((n) => stateOf(w(n)))).toEqual(["short", "ready", "idle"]);
    expect([wl("x", null, 2, "i:1"), wl("x", 0, 0, "i:1"), wl("x", null, null, "i:1")].map(stateOf)).toEqual(["uncounted", "idle", "idle"]);
  });
  it("past ten it is digits", () => {
    const big = inventoryBig.namespaces.find((n) => n.name === "batch")!;
    expect(headline(big)).toBe("batch: 25 of 29 workloads are ready");
  });
});

describe("a namespace whose workloads are of a kind the agent does not list (a CloudNativePG cluster is one bare pod)", () => {
  const svc = (name: string) => ({ name, type: "ClusterIP", ports: ["5432/TCP"], serves: [] });
  const pg = ns("postgresql", [], [svc("pg-rw"), svc("pg-ro"), svc("pg-r")]);
  it("never says nothing runs, and says what it has", () => {
    expect(headline(pg)).toBe("postgresql: no workload of the kinds listed here");
    expect(noWorkloadLede(pg)).toBe("Deployments, StatefulSets, DaemonSets and CronJobs are listed; it has three services.");
    expect(noWorkloadLede(ns("a", [], [svc("x")]))).toBe("Deployments, StatefulSets, DaemonSets and CronJobs are listed; it has one service.");
    expect(noWorkloadLede(ns("a", []))).toBe("Deployments, StatefulSets, DaemonSets and CronJobs are listed.");
    expect(nsNote(pg)).toEqual({ text: "no workload listed", bad: false });
  });
});

describe("the namespace's note in the list", () => {
  it("is red only when something is short, and says system, and never that nothing runs", () => {
    expect(nsNote(shop)).toEqual({ text: "4 of 5 ready", bad: true });
    expect(nsNote(ns("m", [wl("x", 3, 3, "i:1")]))).toEqual({ text: "1 of 1 ready", bad: false });
    expect(nsNote(ns("m", [wl("x", 3, 3, "i:1"), wl("y", null, 2, "i:1")]))).toEqual({ text: "1 of 2 ready, one not counted", bad: false });
    expect(nsNote(ns("m", [wl("x", 0, 0, "i:1")]))).toEqual({ text: "nothing is wanted now", bad: false });
    expect(nsNote(ns("e", []))).toEqual({ text: "no workload listed", bad: false });
    expect(nsNote(ns("k", [wl("x", 3, 3, "i:1")], [], [], true))).toEqual({ text: "system, 1 of 1 ready", bad: false });
    expect(nsNote(ns("k", [wl("x", 0, 3, "i:1")], [], [], true))).toEqual({ text: "system, 0 of 1 ready", bad: true });
    expect(nsNote(ns("k", [], [], [], true))).toEqual({ text: "system, no workload listed", bad: false });
  });
});

describe("the lede", () => {
  it("names a drift in words, and what is not managed by Flux or Helm", () => {
    expect(lede(shop, read)).toBe("orders-api runs 1.9.0, and Git says 1.8.0. debug-shell is not managed by Flux or Helm. One runs on a schedule.");
  });
  it("says no drift while Git is not read, and still says what is not managed", () => {
    expect(lede(shop, { state: "reading", model: null })).toBe("debug-shell is not managed by Flux or Helm. One runs on a schedule.");
    expect(lede(shop, { state: "unread", model: null })).toBe("debug-shell is not managed by Flux or Helm. One runs on a schedule.");
  });
  it("is empty when there is nothing to say", () => {
    expect(lede(ns("a", [wl("x", 1, 1, "i:1")]), read)).toBeNull();
  });
  it("several of one kind are one thing, with at most two names", () => {
    const hand = { type: "unmanaged", name: null, namespace: null, chart: null, path: null } as const;
    const n = ns("a", ["x", "y", "z"].map((x) => wl(x, 1, 1, "i:1", hand)));
    expect(lede(n, read)).toBe("3 workloads are not managed by Flux or Helm: x, y and 1 more.");
  });
  it("a workload with several images does not name a tag", () => {
    const two = { ...w("orders-api"), images: ["r/a:1", "r/b:2"] };
    expect(lede(ns("shop", [two]), read)).toBe("orders-api differs from Git, which says 1.8.0.");
  });
});

describe("what a workload runs, to be set beside what Git says", () => {
  it("is the tag when Git's key is a tag, else the image", () => {
    expect(runs("registry.example/orders-api:1.9.0", "image.tag")).toBe("1.9.0");
    expect(runs("registry.example/orders-api:1.9.0", "image")).toBe("registry.example/orders-api:1.9.0");
    expect(runs("registry.example/x:1.0@sha256:0123456789abcdef0123456789abcdef", "image.tag")).toBe("1.0");
    expect(runs("registry.example/x@sha256:0123456789abcdef0123456789abcdef", "image.tag")).toBe("sha256:0123456789ab");
    expect(runs("localhost:5000/x", "image.tag")).toBe("an image with no tag");
  });
});

describe("the Declared in column", () => {
  it("is the path and line, and what Git says when it drifted", () => {
    expect(declared(w("orders-api"), "shop", read)).toEqual({ kind: "git", where: "apps/base/shop/orders-api.yaml:24", says: "Git says 1.8.0" });
    expect(declared(w("storefront"), "shop", read)).toEqual({ kind: "git", where: "apps/base/shop/storefront.yaml:21", says: null });
  });
  it("is four different facts for the four things that are not a place", () => {
    expect(declared(w("debug-shell"), "shop", read).kind).toBe("unmanaged");
    expect(declared(w("settlement-worker"), "shop", read).kind).toBe("not-found");
    expect(declared(w("settlement-worker"), "shop", { state: "read", model: modelNoRepo }).kind).toBe("not-read");
    expect(declared(w("settlement-worker"), "shop", { state: "unread", model: null }).kind).toBe("not-read");
    expect(declared(w("settlement-worker"), "shop", { state: "reading", model: null }).kind).toBe("reading");
  });
  it("a place whose value is not what runs, with no drift said, is another release's line: no line, 'in <release>'", () => {
    const rel = { type: "helmrelease" as const, name: "report", namespace: "shop", chart: null, path: null };
    const x = wl("worker", 1, 1, "registry.example/worker:1.1.0", rel);
    const key = (git_value: string, drift: boolean) => ({ path: "apps/base/shop/other.yaml", line: 9, key: "image.tag", git_value, drift });
    const at = (k: ReturnType<typeof key>): Git => ({ state: "read", model: { ...model, change_at: { "wl/shop/worker": { image: k, replicas: null } } } });
    expect(declared(x, "shop", at(key("0.0.1", false)))).toEqual({ kind: "release", name: "report" });
    // the same line is its own once it says drift, or equals what runs
    expect(declared(x, "shop", at(key("0.0.1", true))).kind).toBe("git");
    expect(declared(x, "shop", at(key("1.1.0", false))).kind).toBe("git");
  });
  it("an image pinned by digest is compared by its whole digest; a rejected image line takes the replicas line of the target with it", () => {
    const rel = { type: "helmrelease" as const, name: "report", namespace: "shop", chart: null, path: null };
    const d = `sha256:${"ab".repeat(32)}`;
    const x = wl("worker", 1, 1, `registry.example/worker@${d}`, rel);
    const key = (git_value: string, k = "image.tag") => ({ path: "p.yaml", line: 3, key: k, git_value, drift: false });
    const at = (image: ReturnType<typeof key>, replicas: ReturnType<typeof key> | null = null): Git => ({ state: "read", model: { ...model, change_at: { "wl/shop/worker": { image, replicas } } } });
    expect(declared(x, "shop", at(key(d))).kind).toBe("git");
    expect(declared(x, "shop", at(key("sha256:other"), key("1", "replicas")))).toEqual({ kind: "release", name: "report" });
  });
  it("a workload no release owns is that whether or not Git was read", () => {
    expect(declared(w("debug-shell"), "shop", { state: "reading", model: null }).kind).toBe("unmanaged");
  });
  it("a Kustomization and a Helm release are not claimed to be absent from Git", () => {
    const k = wl("k", 1, 1, "i:1", { type: "kustomization", name: "apps", namespace: "flux-system", chart: null, path: "clusters/dev" });
    expect(declared(k, "x", read)).toEqual({ kind: "kustomization", where: "clusters/dev", says: null, by: "flux-system/apps" });
    const h = wl("h", 1, 1, "i:1", { type: "helm", name: null, namespace: null, chart: "coredns", path: null });
    expect(declared(h, "x", read).kind).toBe("helm");
  });
  it("a replicas key drifted is said too", () => {
    const m = { ...model, change_at: { "wl/shop/orders-api": { image: null, replicas: { path: "p.yaml", line: 3, key: "replicaCount", git_value: "3", drift: true } } } };
    expect(declared(w("orders-api"), "shop", { state: "read", model: m })).toEqual({ kind: "git", where: "p.yaml:3", says: "Git says 3 replicas" });
  });
});

describe("the Ready column", () => {
  it("says what the record says: counts, a schedule, nothing wanted, not counted", () => {
    expect(readyWords(w("orders-api"))).toEqual({ text: "1 of 2", bad: true, quiet: false });
    expect(readyWords(w("storefront"))).toEqual({ text: "2 of 2", bad: false, quiet: false });
    expect(readyWords(w("nightly-report"))).toEqual({ text: "runs at 02:15, cluster time", bad: false, quiet: true });
    expect(readyWords({ ...w("nightly-report"), schedule: "0 0 * * 1" })).toEqual({ text: "runs by schedule 0 0 * * 1", bad: false, quiet: true });
    expect(readyWords(wl("x", 0, 0, "i:1"))).toEqual({ text: "none wanted", bad: false, quiet: true });
    expect(readyWords(wl("x", null, 3, "i:1"))).toEqual({ text: "3 wanted, not counted", bad: false, quiet: true });
    expect(readyWords(wl("x", null, null, "i:1"))).toEqual({ text: "not read", bad: false, quiet: true });
  });
  it("a schedule that is not one time a day is shown as it is", () => {
    expect(whenWords("*/5 * * * *")).toBe("by schedule */5 * * * *");
    expect(whenWords("0 0 * * 1")).toBe("by schedule 0 0 * * 1");
    expect(whenWords("5 14 * * *")).toBe("at 14:05, cluster time");
  });
});

describe("images", () => {
  it("drop the registry, cut a digest, and keep a tag", () => {
    expect(shortImage("registry.example/orders-api:1.9.0")).toBe("orders-api:1.9.0");
    expect(shortImage("registry.example/batch/importer:3.1.0@sha256:0123456789abcdef0123456789abcdef")).toBe("importer:3.1.0@sha256:0123456789ab");
    expect(shortImage("busybox")).toBe("busybox");
  });
});

describe("the pods of a workload, as blocks", () => {
  it("is one block a pod: ready, then not ready, and an outline for what is not wanted now", () => {
    expect(podUnits(w("orders-api"), 1)).toEqual(["used", "hot"]);
    expect(podUnits(w("storefront"), 1)).toEqual(["used", "used"]);
    expect(podUnits(w("nightly-report"), 1)).toEqual(["free"]);
    expect(podUnits(wl("x", 0, 0, "i:1"), 1)).toEqual(["free"]);
    expect(podUnits(wl("x", null, 3, "i:1"), 1)).toEqual(["unread", "unread", "unread"]);
  });
  it("past twelve, one block is several pods, and a short workload still shows one that is not ready", () => {
    expect(podUnits(wl("x", 20, 20, "i:1"), 2)).toHaveLength(10);
    const u = podUnits(wl("x", 19, 20, "i:1"), 2);
    expect(u).toHaveLength(10);
    expect(u.at(-1)).toBe("hot");
    expect(podUnits(wl("x", 1, 20, "i:1"), 2)).toEqual(["used", ...Array(9).fill("hot")]);
  });
});

describe("the namespace the page shows", () => {
  it("is the one asked for", () => {
    expect(pickNamespace(inventory, "monitoring")).toMatchObject({ ns: { name: "monitoring" }, fellBack: false });
  });
  it("else the first with a workload short of its count, then the first (one with something not managed by Flux or Helm is not preferred)", () => {
    expect(pickNamespace(inventory, null)).toMatchObject({ ns: { name: "shop" }, fellBack: false });
    // k3s's own coredns and Longhorn's csi pods carry no Flux or Helm label: that is no reason to open on them
    const plain = { ...inventory, namespaces: [ns("a", [wl("x", 1, 1, "i:1")]), ns("b", [wl("y", 1, 1, "i:1", shop.workloads[4]!.managed_by)])] };
    expect(pickNamespace(plain, null).ns!.name).toBe("a");
    const calm = { ...inventory, namespaces: inventory.namespaces.filter((n) => n.name !== "shop") };
    expect(pickNamespace(calm, null).ns!.name).toBe("monitoring");
    expect(pickNamespace({ ...calm, namespaces: calm.namespaces.filter((n) => n.name === "kube-system") }, null).ns!.name).toBe("kube-system");
    expect(pickNamespace({ ...inventory, namespaces: [] }, null).ns).toBeNull();
  });
  it("an unknown one falls back, and says so", () => {
    expect(pickNamespace(inventory, "nope")).toMatchObject({ ns: { name: "shop" }, fellBack: true });
  });
});
