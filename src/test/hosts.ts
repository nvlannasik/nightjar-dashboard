// Invented hosts in the API's shape, for the hosts pages' tests and for scripts/serve-dist.mjs (erasable syntax only,
// no imports but types). Two fleets: the drawn one (a kubeadm control plane of three, a cluster that does not answer,
// two machines outside any cluster) and the real one (a k3s cluster with one server and two agents). "now" is fixtures.NOW.
import type { components } from "../api/schema";

type S = components["schemas"];
type Tone = S["Tone"];

const NOW = "2026-12-22T09:00:00Z";
const ago = (ms: number): string => new Date(Date.parse(NOW) - ms).toISOString().replace(".000Z", "Z");
const H = 3_600_000;

const disk = (total: number, free: number): NonNullable<S["HostMachine"]["disk"]> => {
  const used = Math.round((1 - free / total) * 100);
  return { total_gi: total, available_gi: free, used_pct: used, tone: used >= 85 ? "critical" : used >= 75 ? "warning" : "ok" };
};

const SERVICES = [{ unit: "etcd.service", mi: 260 }, { unit: "containerd.service", mi: 130 }, { unit: "kubelet.service", mi: 110 }, { unit: "systemd-journald.service", mi: 40 }];
const procs = (api: number): S["HostProcess"][] => [
  { name: "kube-apiserver", pid: 1201, mi: api, where: "pod" }, { name: "etcd", pid: 980, mi: 210, where: "etcd.service" },
  { name: "kube-controller", pid: 1302, mi: 120, where: "pod" }, { name: "kubelet", pid: 890, mi: 96, where: "kubelet.service" },
  { name: "containerd", pid: 860, mi: 74, where: "containerd.service" }];

type Opt = {
  total: number; avail: number; disk?: [number, number]; ageSeconds?: number; services?: S["HostService"][]; processes?: S["HostProcess"][]; swap?: string; load?: number[];
};
const machine = (o: Opt): S["HostMachine"] => ({
  age_seconds: o.ageSeconds ?? 24, stale: (o.ageSeconds ?? 24) > 180, total_mi: o.total, available_mi: o.avail, anon_mi: Math.round(o.total * 0.6), cache_mi: 300,
  swap: o.swap ?? "none", all_pods_mi: null, load: o.load ?? [0.42, 0.51, 0.6], uptime_hours: 288, disk: o.disk ? disk(...o.disk) : null,
  services: o.services ?? SERVICES, processes: o.processes ?? procs(890),
});
const pods = (count: number, ws: number, alloc: number): S["HostPods"] => {
  const head = alloc - ws;
  return { count, working_set_mi: ws, allocatable_mi: alloc, headroom_mi: head, tone: (head < 100 ? "critical" : head < 200 ? "warning" : "ok") as Tone };
};
const agent = (age = 24, units: string[] = []): S["HostAgent"] => ({ version: "5", last_seen_seconds: age, units });
const k8s = (o: Partial<NonNullable<S["HostK8s"]>> = {}): S["HostK8s"] => ({ ready: "True", pressure: [], cordoned: false, taints: [], ...o });
const budget = (m: S["HostMachine"], p: S["HostPods"], api: number): S["HostBudget"] => ({
  parts: [{ key: "apiserver", label: "kube-apiserver", mi: api }, { key: "controller", label: "controller-manager", mi: 120 }, { key: "pods", label: "other pods", mi: Math.max(0, p.working_set_mi - api - 120) },
    { key: "etcd", label: "etcd (systemd)", mi: 260 }, { key: "runtime", label: "containerd + kubelet", mi: 240 }, { key: "free", label: "available", mi: m.available_mi }],
  total_mi: m.total_mi, allocatable_mi: p.allocatable_mi,
});

const weekOf = (base: number, wave: number): (number | null)[] => Array.from({ length: 28 }, (_, i) => Math.round(base + Math.sin(i / 3) * wave));
const NO_REPORT = new Set([17, 18]);

type Card = S["HostCard"];
const card = (c: Partial<Card> & Pick<Card, "id">): Card => ({
  name: c.id, cluster: null, roles: [], control_plane: false, holds: [], k8s: null, pods: null, agent: null, host: null, budget: null, last_action: null, flags: [], lowest_7d: [], ...c,
});

const nodeB: Card = (() => {
  const host = machine({ total: 1839, avail: 154, disk: [58, 14] });
  const p = pods(22, 1612, 1700);
  return card({
    id: "node-b", cluster: "dev", roles: ["control-plane"], control_plane: true, holds: ["controller-manager leader", "API VIP (kube-vip)"],
    k8s: k8s({ pressure: ["MemoryPressure"], taints: ["node-role.kubernetes.io/control-plane:NoSchedule"] }), pods: p, agent: agent(), host, budget: budget(host, p, 890),
    last_action: { id: 60, host: "node-b", unit: "kubelet", action: "journal", status: "succeeded", created_at: ago(5 * H), finished_at: ago(5 * H - 4000), exit_code: 0 },
    flags: [{ text: "MemoryPressure", tone: "critical" }, { text: "pods 88Mi from allocatable", tone: "critical" }, { text: "root disk 76%", tone: "warning" }, { text: "154Mi available on the host", tone: "warning" }],
    lowest_7d: weekOf(260, 90).map((v, i) => (NO_REPORT.has(i) ? null : i === 27 ? 154 : v)),
  });
})();
const nodeA: Card = (() => {
  const host = machine({ total: 1839, avail: 412, disk: [58, 34], processes: procs(700) });
  const p = pods(19, 1050, 1700);
  return card({ id: "node-a", cluster: "dev", roles: ["control-plane"], control_plane: true, holds: ["scheduler leader"], k8s: k8s(), pods: p, agent: agent(), host, budget: budget(host, p, 700), lowest_7d: weekOf(430, 40) });
})();
const nodeC: Card = (() => {
  const host = machine({ total: 3792, avail: 2320, disk: [233, 144] });
  const p = pods(20, 1002, 3600);
  return card({ id: "node-c", cluster: "dev", roles: ["control-plane"], control_plane: true, k8s: k8s(), pods: p, agent: agent(), host, budget: budget(host, p, 740), lowest_7d: weekOf(2300, 120) });
})();
const nodeD: Card = card({
  id: "node-d", cluster: "dev", k8s: k8s(), pods: pods(41, 2204, 7600), agent: agent(),
  host: machine({ total: 7802, avail: 4980, disk: [233, 160], services: [{ unit: "containerd.service", mi: 210 }, { unit: "kubelet.service", mi: 128 }], processes: [{ name: "java", pid: 2210, mi: 690, where: "pod" }, { name: "prometheus", pid: 2300, mi: 512, where: "pod" }] }),
  lowest_7d: weekOf(5000, 200),
});
const nodeE: Card = card({
  id: "node-e", cluster: "dev", k8s: k8s({ cordoned: true }), pods: pods(6, 310, 7600),
  flags: [{ text: "cordoned", tone: "warning" }, { text: "no devops-vm-agent reports here", tone: "warning" }],
});
const vmBackup: Card = card({
  id: "vm-backup", agent: agent(24, ["nginx.service", "backup-agent.service"]),
  host: machine({ total: 2048, avail: 1190, disk: [40, 4], load: [0.02, 0.05, 0.01], services: [{ unit: "postgresql.service", mi: 410 }, { unit: "nginx.service", mi: 22 }], processes: [{ name: "postgres", pid: 610, mi: 180, where: "postgresql.service" }, { name: "nginx", pid: 720, mi: 12, where: "nginx.service" }] }),
  last_action: { id: 61, host: "vm-backup", unit: "nginx.service", action: "restart", status: "succeeded", created_at: ago(2 * H), finished_at: ago(2 * H - 9000), exit_code: 0 },
  flags: [{ text: "root disk 90%", tone: "critical" }], lowest_7d: weekOf(1200, 60),
});
const vmBuild: Card = card({
  id: "vm-build", agent: { version: "4", last_seen_seconds: 5400, units: [] },
  host: machine({ total: 4096, avail: 3010, ageSeconds: 5400, disk: [80, 51], services: [{ unit: "docker.service", mi: 380 }], processes: [{ name: "dockerd", pid: 501, mi: 120, where: "docker.service" }] }),
  flags: [{ text: "snapshot 5400s old", tone: "warning" }, { text: "last restart refused", tone: "warning" }], lowest_7d: weekOf(3000, 100),
});

const actions: S["HostAction"][] = [
  { id: 61, host: "vm-backup", unit: "nginx.service", action: "restart", status: "succeeded", created_at: ago(2 * H), finished_at: ago(2 * H - 9000), exit_code: 0 },
  { id: 60, host: "node-b", unit: "kubelet", action: "journal", status: "succeeded", created_at: ago(5 * H), finished_at: ago(5 * H - 4000), exit_code: 0 },
  { id: 58, host: "vm-build", unit: "docker.service", action: "restart", status: "refused", created_at: ago(30 * H), finished_at: ago(30 * H - 2000), exit_code: null },
];

const dev: S["HostGroup"] = {
  name: "dev", reachable: true, note: null,
  holders: [{ label: "controller-manager", node: "node-b" }, { label: "scheduler", node: "node-a" }, { label: "API VIP", node: "node-b" }],
  cards: [nodeB, nodeE, nodeA, nodeC, nodeD],
};
const stg: S["HostGroup"] = { name: "stg", reachable: false, note: "did not answer within 12s", holders: [], cards: [] };

const summary = (clusters: S["HostGroup"][], standalone: Card[]): S["FleetSummary"] => {
  const all = [...clusters.flatMap((g) => g.cards), ...standalone];
  return {
    hosts: all.length, clusters: clusters.length, standalone: standalone.length, reporting: all.filter((c) => c.host && !c.host.stale).length,
    need_look: all.filter((c) => c.flags.some((f) => f.tone === "warning" || f.tone === "critical")).map((c) => c.name),
    unreachable: clusters.filter((g) => !g.reachable).map((g) => g.name),
  };
};

/** The drawn fleet: seven hosts, four of them need a look, and stg did not answer. */
export const fleet: S["Fleet"] = { clusters: [dev, stg], standalone: [vmBackup, vmBuild], actions, unread: ["stg: did not answer within 12s"], summary: summary([dev, stg], [vmBackup, vmBuild]) };

// What the live agent answers: one k3s server (no lease holder) and two agents of 7.6 Gi, no standalone host.
const k3s = (id: string, server: boolean, avail: number, total: number): Card => {
  const host = machine({ total, avail, disk: [58, 30], services: [{ unit: "k3s.service", mi: 900 }], processes: [{ name: "k3s-server", pid: 600, mi: 700, where: "k3s.service" }] });
  const p = pods(server ? 12 : 9, server ? 700 : 900, total - 300);
  return card({
    id, cluster: "dev", roles: server ? ["control-plane", "master"] : [], control_plane: server, k8s: k8s(), pods: p, agent: agent(), host,
    budget: server ? { parts: [{ key: "k3s", label: "k3s (API server, scheduler, controllers, kubelet and datastore in one process)", mi: 900 }, { key: "pods", label: "other pods", mi: 400 }, { key: "free", label: "available", mi: avail }], total_mi: total, allocatable_mi: p.allocatable_mi } : null,
    lowest_7d: weekOf(avail, 30),
  });
};
const real: S["HostGroup"] = { name: "dev", reachable: true, note: null, holders: [], cards: [k3s("node-a", true, 640, 1839), k3s("node-b", false, 5400, 7800), k3s("node-c", false, 5200, 7800)] };
export const fleetReal: S["Fleet"] = { clusters: [real], standalone: [], actions: [], unread: [], summary: summary([real], []) };
export const fleetEmpty: S["Fleet"] = { clusters: [], standalone: [], actions: [], unread: [], summary: summary([], []) };

const lowest = (): S["LowestBucket"][] => weekOf(260, 90).map((mi, i) => ({ at: ago((27 - i) * 6 * H - 0), mi: NO_REPORT.has(i) ? null : i === 27 ? 154 : mi }));

const cardsOf = (f: S["Fleet"]): Card[] => [...f.clusters.flatMap((g) => g.cards), ...f.standalone];
/** `GET /hosts/{id}`: the card with its week, what moved, the disk's forecast and the silences. */
export const hostOf = (id: string, f: S["Fleet"] = fleet): { host: Card; history: S["HostHistory"] | null; actions: S["HostAction"][]; unread: string[] } | null => {
  const host = cardsOf(f).find((c) => c.id === id || (!c.cluster && c.name === id));
  if (!host) return null;
  const history: S["HostHistory"] | null = host.lowest_7d.length === 0 ? { lowest: [], moved: [], root_disk: null, gaps: [] } : {
    lowest: lowest(),
    moved: [{ name: "kube-apiserver (pod)", start: "747Mi", end: "890Mi", change: "+143Mi" }, { name: "systemd-journald.service", start: "34Mi", end: "40Mi", change: "+6Mi" }],
    root_disk: { used_percent: host.host?.disk?.used_pct ?? 0, change_per_day: "+0.4Gi", days_to_full: 29, forecast: null },
    gaps: ["2026-12-18T01:00:00.000Z → 2026-12-18T12:00:00.000Z (660 min)"],
  };
  // Two weeks as a host can really have them: node-d reported once, between two silences; vm-backup has one point in all.
  const only = (at: number[]) => (history ? { ...history, lowest: history.lowest.filter((_, i) => at.includes(i)).map((b, i, all) => ({ ...b, mi: all.length === 1 || i === 1 ? b.mi : null })) } : history);
  const shown = host.id === "node-d" ? only([4, 14, 22]) : host.id === "vm-backup" ? only([27]) : history;
  return { host, history: shown, actions: actions.filter((a) => a.host === host.id), unread: [] };
};
/** `GET /clusters/{name}/hosts`. */
export const clusterOf = (name: string, f: S["Fleet"] = fleet): { group: S["HostGroup"]; actions: S["HostAction"][]; unread: string[] } | null => {
  const group = f.clusters.find((g) => g.name === name);
  return group ? { group, actions: f.actions.filter((a) => group.cards.some((c) => c.id === a.host)), unread: f.unread.filter((u) => u.startsWith(`${name}:`)) } : null;
};

/** Names of 120 and 60 characters, as the real ones may be: a standalone host and a cluster that did not answer. */
export const LONG_HOST = `a-host-named-by-someone-who-likes-long-names-${"x".repeat(75)}`;
export const LONG_CLUSTER = `a-cluster-of-sixty-characters-${"y".repeat(30)}`;
export const fleetLong: S["Fleet"] = (() => {
  const standalone = [{ ...vmBackup, id: LONG_HOST, name: LONG_HOST }, vmBuild];
  const clusters = [dev, { ...stg, name: LONG_CLUSTER }];
  return { ...fleet, clusters, standalone, unread: [`${LONG_CLUSTER}: did not answer within 12s`], summary: summary(clusters, standalone) };
})();
