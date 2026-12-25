// Invented clusters in the API's shape, for the Cluster page's tests and for scripts/serve-dist.mjs (erasable syntax only, no imports
// but types). The drawn one: `shop` with six workloads, one of them short of a pod, one made by hand, one drifted from Git, one that
// runs on a schedule. The big one: 24 namespaces, a namespace of 30 workloads, a name of 60 characters, an image with a digest, a
// workload that wants no pod. "now" is fixtures.NOW.
import type { components } from "../api/schema";

type S = components["schemas"];
type Workload = S["InventoryWorkload"];
type Namespace = S["InventoryNamespace"];

export const clusters: S["ClusterList"] = { items: [{ name: "dev", local: true }, { name: "stg", local: false }] };
export const oneCluster: S["ClusterList"] = { items: [{ name: "dev", local: true }] };

const flux = (name: string, chart: string | null = "main@1.0.1"): S["ManagedBy"] => ({ type: "helmrelease", name, namespace: "flux-app", chart, path: null });
const byHand: S["ManagedBy"] = { type: "unmanaged", name: null, namespace: null, chart: null, path: null };

export const wl = (name: string, ready: number | null, desired: number | null, image: string, managed_by: S["ManagedBy"] = flux(name), o: Partial<Workload> = {}): Workload =>
  ({ kind: "Deployment", name, ready, desired, images: [image], managed_by, schedule: null, ...o });
const svc = (name: string, ports: string[], serves: string[]): S["InventoryService"] => ({ name, type: "ClusterIP", ports, serves });
const ingress = (name: string, host: string, service: string): S["InventoryIngress"] => ({ name, hosts: [host], backends: [{ host, service }] });
export const ns = (name: string, workloads: Workload[], services: S["InventoryService"][] = [], ingresses: S["InventoryIngress"][] = [], system = false): Namespace =>
  ({ name, system, workloads, services, ingresses });

export const shop = ns("shop", [
  wl("storefront", 2, 2, "registry.example/storefront:2.4.1"),
  wl("checkout-gateway", 2, 2, "registry.example/checkout-gateway:1.3.0"),
  wl("orders-api", 1, 2, "registry.example/orders-api:1.9.0"),
  wl("settlement-worker", 1, 1, "registry.example/settlement-worker:1.1.0"),
  wl("debug-shell", 1, 1, "docker.io/library/busybox:1.36", byHand),
  wl("nightly-report", null, null, "registry.example/report:0.4.0", flux("report", null), { kind: "CronJob", schedule: "15 2 * * *" }),
], [svc("storefront", ["80/TCP"], ["storefront"]), svc("checkout-gateway", ["8080/TCP"], ["checkout-gateway"]), svc("orders-api", ["8080/TCP"], ["orders-api"])],
[ingress("storefront", "shop.example", "storefront")]);

const drawnNamespaces: Namespace[] = [
  shop,
  ns("monitoring", [
    wl("prometheus-server", 1, 1, "quay.io/prometheus/prometheus:v3.1.0", flux("prometheus", null), { kind: "StatefulSet" }),
    wl("grafana", 1, 1, "docker.io/grafana/grafana:12.1.0", flux("grafana", null)),
    wl("fluent-bit", 5, 5, "docker.io/fluent/fluent-bit:4.0.1", flux("fluentbit", null), { kind: "DaemonSet" }),
  ], [svc("grafana", ["3000/TCP"], ["grafana"])], [ingress("grafana", "grafana.example", "grafana")]),
  ns("devops-tools", [wl("devops-ai-agent", 1, 1, "docker.io/example/nightjar-agent:sha-0000000", flux("devops-ai-stack", null))]),
  ns("sandbox", []),
  ns("kube-system", [
    wl("coredns", 1, 1, "docker.io/rancher/mirrored-coredns-coredns:1.12.0", { type: "helm", name: null, namespace: null, chart: "coredns", path: null }),
    wl("kube-vip", 3, 3, "ghcr.io/kube-vip/kube-vip:v1.0.0", byHand, { kind: "DaemonSet" }),
  ], [svc("kube-dns", ["53/UDP", "53/TCP"], ["coredns"])], [], true),
  ns("flux-system", [
    wl("source-controller", 1, 1, "ghcr.io/fluxcd/source-controller:v1.5.0", { type: "kustomization", name: "flux-system", namespace: "flux-system", chart: null, path: "clusters/dev/flux-system" }),
  ], [], [], true),
];
export const inventory: S["Inventory"] = { scanned: { namespaces: drawnNamespaces.length, complete: true }, namespaces: drawnNamespaces };
export const inventoryEmpty: S["Inventory"] = { scanned: { namespaces: 0, complete: true }, namespaces: [] };
export const inventoryPartial: S["Inventory"] = { ...inventory, scanned: { namespaces: 6, complete: false } };

// What real data does: a namespace of 30 workloads (four short of pods, one that wants none), a name of 60 characters, an image with a digest.
export const LONG_NAME = "a-workload-named-by-someone-who-likes-long-names-0123456789-xy"; // 60 characters
const DIGEST = "registry.example/batch/importer:3.1.0@sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const batch = ns("batch", Array.from({ length: 30 }, (_, i) => {
  const name = i === 7 ? LONG_NAME : `job-runner-${String(i + 1).padStart(2, "0")}`;
  if (i === 3) return wl(name, 0, 0, "registry.example/batch/runner:1.0.0");
  if (i === 11) return wl(name, 1, 3, DIGEST);
  if (i === 19 || i === 25 || i === 28) return wl(name, 0, 2, "registry.example/batch/runner:1.0.0");
  return wl(name, 2, 2, "registry.example/batch/runner:1.0.0");
}), [svc("job-api", ["8080/TCP"], ["job-runner-01", "job-runner-02"])], [ingress("jobs", "jobs.example", "job-api")]);
const teams = Array.from({ length: 17 }, (_, i) => ns(`team-${String(i + 1).padStart(2, "0")}`, [wl(`web-${i + 1}`, 1, 1, "registry.example/web:1.0.0")]));
export const inventoryBig: S["Inventory"] = {
  scanned: { namespaces: 24, complete: true },
  namespaces: [...drawnNamespaces.slice(0, 4), batch, ...teams, ...drawnNamespaces.slice(4)],
};
export const inventoryLong: S["Inventory"] = {
  scanned: { namespaces: 2, complete: true },
  namespaces: [ns("a-namespace-of-exactly-sixty-three-characters-0123456789-abcdefghij", [
    wl(LONG_NAME, 1, 2, `registry.example/${LONG_NAME}:1.0.0`),
    wl("short", 1, 1, "registry.example/short:1.0.0", byHand),
  ], [svc(LONG_NAME, ["8080/TCP"], [LONG_NAME])], [ingress("long", "a-host-name-that-goes-on-and-on-and-on-and-on-and-on.long-domain.example", LONG_NAME)]), shop],
};

const key = (path: string, line: number, git_value: string, drift: boolean, k = "image.tag"): S["GitKey"] => ({ path, line, key: k, git_value, drift });
const node = (id: string, kind: string, namespace: string, name: string | null, host: string | null = null, workload_kind: string | null = null): S["ModelNode"] =>
  ({ id, kind, namespace, host, name, workload_kind });
const edge = (from: string, to: string, kind: string, certainty: string, role: string | null = "app"): S["ModelEdge"] => ({ from, to, kind, certainty, role, evidence: [] });

export const model: NonNullable<S["ClusterModelAnswer"]["model"]> = {
  snapshot: { at: "2026-12-22T08:58:00Z", applied_revision: "main@sha1:4f1c2d3", repo_revision: "4f1c2d3" },
  nodes: [
    node("host/shop/shop.example", "host", "shop", null, "shop.example"),
    node("svc/shop/storefront", "service", "shop", "storefront"),
    ...["storefront", "checkout-gateway", "orders-api", "settlement-worker"].map((n) => node(`wl/shop/${n}`, "workload", "shop", n, null, "Deployment")),
  ],
  edges: [
    edge("host/shop/shop.example", "svc/shop/storefront", "routes", "declared", null),
    edge("wl/shop/storefront", "wl/shop/checkout-gateway", "calls", "observed"),
    edge("wl/shop/checkout-gateway", "wl/shop/orders-api", "calls", "observed"),
  ],
  external: [{ workload: "wl/shop/checkout-gateway", host: "payments.example", via: "PAYMENTS_URL" }],
  unknowns: ["git history: the worker did not answer for HelmRelease/report"],
  change_at: {
    "wl/shop/orders-api": { image: key("apps/base/shop/orders-api.yaml", 24, "1.8.0", true), replicas: null },
    "wl/shop/storefront": { image: key("apps/base/shop/storefront.yaml", 21, "2.4.1", false), replicas: null },
    "wl/shop/checkout-gateway": { image: key("apps/base/shop/checkout-gateway.yaml", 22, "1.3.0", false), replicas: null },
  },
};
/** Git was read (there is a repo revision) and nothing was found for a release; and Git was not read at all. */
export const modelNoRepo: typeof model = { ...model, snapshot: { ...model.snapshot, repo_revision: null }, change_at: {}, unknowns: ["GitOps is not configured: where-to-change is unavailable"] };
export const modelAnswer: S["ClusterModelAnswer"] = { model };
export const noModelYet: S["ClusterModelAnswer"] = { model: null };
