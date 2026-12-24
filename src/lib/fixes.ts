// What a stored remediation says, in words. The params are written by the agent, but they are read here as
// unknown JSON: a missing or odd value gives a plainer sentence, never a throw and never "undefined".
type Json = Record<string, unknown>;
export type FixText = { what: string; target: string | null; why: string | null };

const obj = (v: unknown): Json => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : {});
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
// A value that is shown: a string or a number, never an object.
const shown = (v: unknown): string | null => str(v) ?? (num(v) === null ? null : String(num(v)));

// A Map, not an object: the field comes from outside, and "constructor" must not find a function.
const FIELDS = new Map([
  ["image", "image"], ["replicas", "replicas"], ["limits.memory", "memory limit"], ["limits.cpu", "CPU limit"],
  ["requests.memory", "memory request"], ["requests.cpu", "CPU request"],
]);
const RESOURCES: [string, string][] = [["memory_limit", "memory limit"], ["memory_request", "memory request"], ["cpu_limit", "CPU limit"], ["cpu_request", "CPU request"]];

export function describeFix(r: { action: string; params: Record<string, unknown> }): FixText {
  const p = obj(r.params);
  const why = str(p.reason);
  const gitops = p.gitops === true;
  if (gitops && p.revert === true) return { what: revert(p), target: gitTarget(p), why };
  if (gitops && Array.isArray(p.changes) && p.changes.length) return { what: changed(p), target: gitTarget(p), why };
  return { ...direct(r.action, p), why };
}

const helm = (p: Json) => str(obj(p.helmRelease).name);
// "deployment/shop/orders-api" names the workload by its last part; without it the release's name stands in.
const parts = (w: unknown) => (str(w) ?? "").split("/").filter(Boolean);
const workload = (p: Json) => parts(p.workload).pop() ?? helm(p);

function revert(p: Json): string {
  const sha = str(p.sha);
  return `Undo ${sha ? `commit ${sha.slice(0, 7)}` : "a commit"} of ${helm(p) ?? "the release"}`;
}

function changed(p: Json): string {
  const name = workload(p) ?? "the release";
  const parts = (p.changes as unknown[]).map((c) => {
    const { field, from, to } = obj(c);
    const f = str(field);
    const noun = f ? (FIELDS.has(f) ? `the ${FIELDS.get(f)}` : f) : "a value";
    return `${noun} of ${name} from ${shown(from) ?? "nothing"} to ${shown(to) ?? "nothing"}`;
  });
  return `Change ${parts.join(" and ")}`;
}

function gitTarget(p: Json): string | null {
  const w = parts(p.workload);
  if (w.length >= 3) return `${w[0]} ${w.slice(1).join("/")}`;
  const h = obj(p.helmRelease);
  const name = str(h.name);
  return name ? `HelmRelease ${str(h.namespace) ? `${str(h.namespace)}/` : ""}${name}` : null;
}

const named = (kind: string | null, ns: string | null, name: string | null) => (name ? [kind, ns ? `${ns}/${name}` : name].filter(Boolean).join(" ") : null);

function direct(action: string, p: Json): { what: string; target: string | null } {
  const name = str(p.name);
  const w = name ?? "the workload";
  const target = named(str(p.kind), str(p.namespace), name);
  switch (action) {
    case "k8s_rollout_restart": return { what: `Restart ${w}`, target };
    case "k8s_scale": return { what: scale(w, num(p.replicas)), target };
    case "k8s_set_image": { const i = str(p.image); return { what: `Change the image of ${w}${i ? ` to ${i}` : ""}`, target }; }
    case "k8s_set_resources": return { what: resources(w, p), target };
    case "k8s_delete_pod": { const pod = str(p.pod); return { what: `Delete the pod${pod ? ` ${pod}` : ""}`, target: named("pod", str(p.namespace), pod) }; }
    case "k8s_delete_orphan": return { what: `Delete the unused ${str(p.kind) ?? "resource"}${name ? ` ${name}` : ""}`, target };
    case "k8s_cordon": case "k8s_uncordon": case "k8s_drain": return node(action, str(p.node));
    case "vm_restart_service": return vm(str(p.unit), str(p.host));
    case "k8s_rollout_undo": { const rev = num(p.to_revision); return { what: `Roll ${w} back to ${rev === null ? "its previous revision" : `revision ${rev}`}`, target }; }
    case "flux_reconcile": return { what: `Restore what Git declares for ${w}`, target };
    default: return { what: str(p.summary)?.replace(/`/g, "").trim() || inWords(action), target: null };
  }
}

const scale = (w: string, n: number | null) =>
  n === null ? `Scale ${w}` : n === 0 ? `Scale ${w} down to 0 replicas` : `Scale ${w} to ${n} ${n === 1 ? "replica" : "replicas"}`;

function resources(w: string, p: Json): string {
  const set = RESOURCES.flatMap(([key, label]) => (shown(p[key]) ? [`the ${label} to ${shown(p[key])}`] : []));
  if (set.length === 0) return `Set the resources of ${w}`;
  if (set.length === 1) return `Set ${set[0]!.replace(" to ", ` of ${w} to `)}`;
  return `Set ${set.slice(0, -1).join(", ")} and ${set.at(-1)} on ${w}`;
}

function node(action: string, n: string | null) {
  const x = n ?? "this node";
  const what = action === "k8s_cordon" ? `Keep new pods off ${x}` : action === "k8s_uncordon" ? `Let new pods onto ${x} again` : `Move every pod off ${x}`;
  return { what, target: n };
}

function vm(unit: string | null, host: string | null) {
  const where = host ? ` on ${host}` : "";
  return { what: `Restart ${unit ?? "the service"}${where}`, target: unit ? `${unit}${where}` : host };
}

const inWords = (action: string): string => {
  const s = String(action).replace(/[_-]+/g, " ").trim();
  return s ? s[0]!.toUpperCase() + s.slice(1) : "A change";
};
