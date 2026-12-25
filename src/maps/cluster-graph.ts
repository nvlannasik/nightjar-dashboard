import type { Declared, Git, Ns, Wl } from "../lib/cluster";
import { declared, readyWords, stateOf } from "../lib/cluster";
import { safeHref } from "../lib/safeHref";
import { plural } from "../lib/words";

export type Lane = "host" | "service" | "workload" | "declared";
export type Link = { anchor: string } | { href: string } | null;
/** `warn`: short of pods, or not what Git says (the thick border); `off`: not managed by Flux or Helm (dashed); `hatch`: wants pods and nobody counted them. */
export type ClusterNode = { id: string; lane: Lane; row: number; title: string; sub: string; tone: "warn" | "off" | "hatch" | null; link: Link };
export type ClusterEdge = { id: string; source: string; target: string; off: boolean };
/** `left`: what the map does not draw, in words, so that the page can say it under the map. */
export type ClusterGraph = { nodes: ClusterNode[]; edges: ClusterEdge[]; left: string[] };

/** The id of a workload's row in the table, and of its card on the map: a Deployment and a StatefulSet may share a name. */
export const wlKey = (w: Wl): string => `${w.kind}/${w.name}`;
export const rowId = (w: Wl): string => `w-${w.kind}-${w.name}`;

// A card is a link to a web address only for a plain host name: "*", a wildcard or anything with a scheme in it is shown as text.
const hrefOf = (host: string): string | null => (/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/i.test(host) ? safeHref(`https://${host}`) : null);

const DECLARED: Record<Declared["kind"], { title: string; sub: (d: Declared) => string }> = {
  git: { title: "Git", sub: (d) => (d.kind === "git" && d.says ? "drifted" : "in step") },
  unmanaged: { title: "not managed", sub: () => "by Flux or Helm" },
  "not-found": { title: "Git", sub: () => "no line found" },
  release: { title: "Release", sub: (d) => (d.kind === "release" ? d.name : "") },
  "not-read": { title: "Git", sub: () => "not read" },
  reading: { title: "Git", sub: () => "reading" },
  kustomization: { title: "Kustomization", sub: (d) => (d.kind === "kustomization" ? d.by : "") },
  helm: { title: "Helm", sub: () => "no Flux" },
};

/**
 * One namespace as lanes: the address it is reached at, the Service, what runs, and where it is declared. Every edge is a relation
 * the API states (an Ingress backend, the workloads a Service serves, what owns a workload), never one read off a name. A workload
 * stands on its own row; a Service stands on the row of the first workload it serves, and an address on the row of its first Service.
 */
export function buildClusterGraph(ns: Ns, git: Git): ClusterGraph {
  const nodes: ClusterNode[] = [];
  const edges: ClusterEdge[] = [];
  const edge = (source: string, target: string, off = false) => edges.push({ id: `${source}>${target}`, source, target, off });
  const services = new Map(ns.services.map((s) => [s.name, s]));
  const hostsOf = (svc: string): string[] => [...new Set(ns.ingresses.flatMap((i) => i.backends.filter((b) => b.service === svc).map((b) => b.host)))];
  const ingressOf = (host: string): string => ns.ingresses.find((i) => i.backends.some((b) => b.host === host))?.name ?? "";
  const placed = new Set<string>();
  let row = 0;

  const putService = (name: string, at: number) => {
    const s = services.get(name)!;
    placed.add(`svc/${name}`);
    nodes.push({ id: `svc/${name}`, lane: "service", row: at, title: s.name, sub: s.ports.join(", ") || "no port", tone: null, link: null });
  };
  const putHosts = (svc: string, from: number): number => {
    let at = from;
    for (const h of hostsOf(svc)) {
      const id = `host/${h}`;
      if (!placed.has(id)) {
        placed.add(id);
        const href = hrefOf(h);
        nodes.push({ id, lane: "host", row: at++, title: h === "*" ? "any host" : h, sub: ingressOf(h), tone: null, link: href ? { href } : null });
      }
      edge(id, `svc/${svc}`);
    }
    return at;
  };

  for (const w of ns.workloads) {
    const id = `wl/${wlKey(w)}`;
    const serving = ns.services.filter((s) => s.serves.includes(w.name));
    // each new Service starts below what the one before it took (its hosts stand on the rows from its own)
    let ends = row;
    for (const s of serving.filter((x) => !placed.has(`svc/${x.name}`))) {
      putService(s.name, ends);
      ends = Math.max(putHosts(s.name, ends), ends + 1);
    }
    for (const s of serving) edge(`svc/${s.name}`, id);
    nodes.push({ id, lane: "workload", row, title: w.name, sub: readyWords(w).text, tone: stateOf(w) === "short" ? "warn" : stateOf(w) === "uncounted" ? "hatch" : null, link: { anchor: rowId(w) } });
    const d = declared(w, ns.name, git);
    const words = DECLARED[d.kind];
    nodes.push({ id: `decl/${wlKey(w)}`, lane: "declared", row, title: words.title, sub: words.sub(d), tone: d.kind === "unmanaged" ? "off" : d.kind === "git" && d.says ? "warn" : null, link: { anchor: rowId(w) } });
    edge(id, `decl/${wlKey(w)}`, d.kind === "unmanaged");
    row = Math.max(ends, row + 1);
  }
  for (const s of ns.services) {
    if (placed.has(`svc/${s.name}`)) continue;
    putService(s.name, row);
    row = Math.max(putHosts(s.name, row), row + 1);
  }
  return { nodes, edges, left: leftOut(ns, git) };
}

/** What the lanes cannot show: an address whose Service is elsewhere, an address with no Service, and the model's calls and dependencies. */
function leftOut(ns: Ns, git: Git): string[] {
  const names = new Set(ns.services.map((s) => s.name));
  const backends = ns.ingresses.flatMap((i) => i.backends);
  const elsewhere = new Set(backends.filter((b) => !names.has(b.service)).map((b) => b.host));
  const routed = new Set(backends.map((b) => b.host));
  const bare = new Set(ns.ingresses.flatMap((i) => i.hosts).filter((h) => !routed.has(h)));
  const out: string[] = [];
  if (elsewhere.size) out.push(`${plural(elsewhere.size, "address", "addresses")} whose service is not in this namespace`);
  if (bare.size) out.push(`${plural(bare.size, "address", "addresses")} with no service`);
  if (git.state === "read") {
    const mine = git.model.edges.filter((e) => e.from.startsWith(`wl/${ns.name}/`));
    const calls = mine.filter((e) => e.kind === "calls").length;
    const depends = mine.filter((e) => e.kind === "depends").length;
    if (calls) out.push(plural(calls, "call between workloads", "calls between workloads"));
    if (depends) out.push(plural(depends, "dependency of a workload", "dependencies of workloads"));
  }
  return out;
}
