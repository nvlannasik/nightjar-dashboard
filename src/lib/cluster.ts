import type { components } from "../api/schema";
import { count } from "./words";

type S = components["schemas"];
type GitKey = S["GitKey"];
export type Ns = S["InventoryNamespace"];
export type Wl = S["InventoryWorkload"];
export type Model = NonNullable<S["ClusterModelAnswer"]["model"]>;

/** What the page knows of Git: the model is still being built, it never came, or it is here. */
export type Git = { state: "reading" | "unread"; model: null } | { state: "read"; model: Model };

export type State = "ready" | "short" | "uncounted" | "idle";

/**
 * What a workload is, said once for the headline, the list, the picture and the map. `idle`: it wants no pod now (none wanted, or it runs on
 * a schedule). `uncounted`: it wants pods and nobody counted the ready ones. `short`: fewer ready than wanted.
 */
export function stateOf(w: Wl): State {
  if (w.desired === null || w.desired === 0) return "idle";
  if (w.ready === null) return "uncounted";
  return w.ready < w.desired ? "short" : "ready";
}
/** Short of the pods it wants: the one state in the table that someone acts on. */
export const isShort = (w: Wl): boolean => stateOf(w) === "short";
/** No Flux or Helm label on it: the cluster does not say who made it (a controller or the distribution may have), so it is not "by hand". */
export const unmanaged = (w: Wl): boolean => w.managed_by.type === "unmanaged";

const num = (n: number, words: boolean) => (words ? count(n).toLowerCase() : String(n));

const count1 = (ws: Wl[]) => {
  const st = ws.map(stateOf);
  const n = (x: State) => st.filter((y) => y === x).length;
  const [ready, uncounted, idle] = [n("ready"), n("uncounted"), n("idle")];
  return { wanting: ws.length - idle, ready, uncounted, idle };
};

/** "shop: four of five workloads are ready". Only what wants pods is counted; one nobody counted is said. Words up to ten workloads, digits past it. */
export function headline(ns: Ns): string {
  const { wanting, ready, uncounted } = count1(ns.workloads);
  if (ns.workloads.length === 0) return `${ns.name}: no workload of the kinds listed here`;
  if (wanting === 0) return `${ns.name}: nothing is wanted now`;
  const words = wanting <= 10;
  const tail = uncounted === 0 ? "" : `, ${num(uncounted, uncounted <= 10)} ${uncounted === 1 ? "was" : "were"} not counted`;
  if (ready === wanting) return `${ns.name}: ${wanting === 1 ? "its one workload is" : wanting === 2 ? "both workloads are" : `all ${num(wanting, words)} workloads are`} ready`;
  if (wanting === 1) return `${ns.name}: its one workload ${uncounted === 1 ? "was not counted" : "is not ready"}`;
  if (ready === 0) return `${ns.name}: none of its ${num(wanting, words)} workloads is ready${tail}`;
  return `${ns.name}: ${num(ready, words)} of ${num(wanting, words)} workloads ${ready === 1 ? "is" : "are"} ready${tail}`;
}

/** What a namespace with no workload of the four kinds says: the kinds listed, and the services it does have. */
export function noWorkloadLede(ns: Ns): string {
  const n = ns.services.length;
  return `Deployments, StatefulSets, DaemonSets and CronJobs are listed${n > 0 ? `; it has ${num(n, n <= 10)} ${n === 1 ? "service" : "services"}` : ""}.`;
}

/** The note under a namespace in the list: red only when something is short. */
export function nsNote(ns: Ns): { text: string; bad: boolean } {
  const { wanting, ready, uncounted } = count1(ns.workloads);
  const short = ns.workloads.filter(isShort).length;
  const sys = ns.system ? "system, " : "";
  if (ns.workloads.length === 0) return { text: `${sys}no workload listed`, bad: false };
  if (wanting === 0) return { text: `${sys}nothing is wanted now`, bad: false };
  const not = uncounted === 0 ? "" : `, ${uncounted === 1 ? "one" : uncounted} not counted`;
  return { text: `${sys}${ready} of ${wanting} ready${not}`, bad: short > 0 };
}

const shortDigest = (d: string) => (d.startsWith("sha256:") ? `sha256:${d.slice(7, 19)}` : d.slice(0, 19));
const parts = (image: string) => {
  const [ref = "", digest] = image.split("@");
  const last = ref.slice(ref.lastIndexOf("/") + 1);
  return { ref, digest: digest ?? null, name: last, tag: last.includes(":") ? last.slice(last.indexOf(":") + 1) : null };
};

/** What an image is, to be set beside Git's value for the key that holds it: the tag when the key is a tag, else the whole image. */
export function runs(image: string, key: string, whole = false): string {
  const p = parts(image);
  const dg = (d: string) => (whole ? d : shortDigest(d));
  if (/tag$/i.test(key)) return p.tag ?? (p.digest ? dg(p.digest) : "an image with no tag");
  return p.ref + (p.digest ? `@${dg(p.digest)}` : "");
}

/** An image as the table prints it: no registry, no path, the digest cut. The whole reference stands in the cell's title. */
export function shortImage(image: string): string {
  const p = parts(image);
  return p.name + (p.digest ? `@${shortDigest(p.digest)}` : "");
}

export type Declared =
  | { kind: "git"; where: string; says: string | null }
  | { kind: "unmanaged" | "not-found" | "not-read" | "reading" | "helm" }
  | { kind: "release"; name: string }
  | { kind: "kustomization"; where: string | null; says: null; by: string };

const keysOf = (git: Git, ns: string, w: Wl) => (git.state === "read" ? git.model.change_at[`wl/${ns}/${w.name}`] : undefined);

/**
 * Where a workload is declared. Four things that are not a place are four facts: not managed by Flux or Helm (no release owns it), Git
 * was not read (no model, or one built without the repository), still being read, and read but this release is not in it. A Kustomization
 * and a Helm release are not located by the model, so nothing is said of them but what the cluster says.
 */
export function declared(w: Wl, ns: string, git: Git): Declared {
  const m = w.managed_by;
  if (m.type === "unmanaged") return { kind: "unmanaged" };
  const keys = keysOf(git, ns, w);
  // A place whose value is not what runs, and is not flagged as drift, cannot be this workload's (another release's line in the same file): it is not shown as its own.
  const mine = (k: GitKey | null | undefined, running: string | null): k is GitKey => !!k && (k.drift || running === null || running === k.git_value);
  const image = keys?.image && mine(keys.image, w.images.length === 1 ? runs(w.images[0]!, keys.image.key, true) : null) ? keys.image : null;
  // an image line that is another workload's takes the replicas line of the same target with it
  const key = image ?? (keys?.image ? null : mine(keys?.replicas, w.desired === null ? null : String(w.desired)) ? keys!.replicas : null);
  if (!key && (keys?.image || keys?.replicas) && m.type === "helmrelease" && m.name) return { kind: "release", name: m.name };
  if (key) {
    const drifted = keys?.image?.drift ? keys.image : keys?.replicas?.drift ? keys.replicas : null;
    const says = !drifted ? null : drifted === keys?.replicas ? `Git says ${drifted.git_value} replicas` : `Git says ${drifted.git_value}`;
    return { kind: "git", where: `${key.path}:${key.line}`, says };
  }
  if (m.type === "kustomization") return { kind: "kustomization", where: m.path, says: null, by: `${m.namespace}/${m.name}` };
  if (m.type === "helm") return { kind: "helm" };
  if (git.state === "reading") return { kind: "reading" };
  return git.state === "read" && git.model.snapshot.repo_revision !== null ? { kind: "not-found" } : { kind: "not-read" };
}

const driftOf = (w: Wl, ns: string, git: Git) => {
  const k = keysOf(git, ns, w);
  return k?.image?.drift ? { key: k.image, what: "image" as const } : k?.replicas?.drift ? { key: k.replicas, what: "replicas" as const } : null;
};

const names = (ws: Wl[]) => `${ws.slice(0, 2).map((w) => w.name).join(", ").replace(/, ([^,]*)$/, ws.length === 2 ? " and $1" : ", $1")}${ws.length > 2 ? ` and ${ws.length - 2} more` : ""}`;

/** Up to two things worth knowing, in words: a drift from Git, and what is not managed by Flux or Helm. Nothing else, and nothing that was not read. */
export function lede(ns: Ns, git: Git): string | null {
  const drifted = ns.workloads.filter((w) => driftOf(w, ns.name, git));
  const hand = ns.workloads.filter(unmanaged);
  const out: string[] = [];
  if (drifted.length === 1) {
    const w = drifted[0]!;
    const d = driftOf(w, ns.name, git)!;
    const value = d.what === "image" ? d.key.git_value : `${d.key.git_value} replicas`;
    out.push(d.what === "image" && w.images.length === 1 ? `${w.name} runs ${runs(w.images[0]!, d.key.key)}, and Git says ${d.key.git_value}.` : `${w.name} differs from Git, which says ${value}.`);
  } else if (drifted.length > 1) out.push(`${drifted.length} workloads differ from Git: ${names(drifted)}.`);
  if (hand.length === 1) out.push(`${hand[0]!.name} is not managed by Flux or Helm.`);
  else if (hand.length > 1) out.push(`${hand.length} workloads are not managed by Flux or Helm: ${names(hand)}.`);
  const timed = ns.workloads.filter((w) => w.desired === null && w.schedule).length;
  if (timed > 0) out.push(`${timed === 1 ? "One runs" : `${timed} run`} on a schedule.`);
  return out.length ? out.join(" ") : null;
}

const pad = (n: string) => n.padStart(2, "0");
/** "at 02:15" for one time a day; any other schedule is shown as it is (its zone is the cluster's, and is not claimed). */
export function whenWords(schedule: string): string {
  const m = /^(\d{1,2}) (\d{1,2}) \* \* \*$/.exec(schedule.trim());
  return m && Number(m[1]) < 60 && Number(m[2]) < 24 ? `at ${pad(m[2]!)}:${pad(m[1]!)}, cluster time` : `by schedule ${schedule}`;
}

/** The Ready column: what the record says, in red only what is short, and quiet where there is no count to read. */
export function readyWords(w: Wl): { text: string; bad: boolean; quiet: boolean } {
  if (w.desired === null) return { text: w.schedule ? `runs ${whenWords(w.schedule)}` : "not read", bad: false, quiet: true };
  if (w.desired === 0) return { text: "none wanted", bad: false, quiet: true };
  if (w.ready === null) return { text: `${w.desired} wanted, not counted`, bad: false, quiet: true };
  return { text: `${w.ready} of ${w.desired}`, bad: isShort(w), quiet: false };
}

export type PodUnit = "used" | "hot" | "free" | "unread";
export const MAX_BLOCKS = 12;

/** How many pods one block stands for: one up to 12 pods in the largest workload, above that as many as keep it at 12. */
export const podsPerBlock = (ws: Wl[]): number => Math.max(1, Math.ceil(Math.max(0, ...ws.map((w) => w.desired ?? 0)) / MAX_BLOCKS));

/** Ready, then not ready (hot); an outline where no pod is wanted now (a schedule, none wanted, a count not read), at least one block of each state there is. */
export function podUnits(w: Wl, per: number): PodUnit[] {
  if (w.desired === null || w.desired === 0) return ["free"];
  const total = Math.ceil(w.desired / per);
  if (w.ready === null) return Array.from({ length: total }, (): PodUnit => "unread");
  if (w.ready >= w.desired) return Array.from({ length: total }, (): PodUnit => "used");
  const used = Math.min(total - 1, Math.round(w.ready / per));
  return Array.from({ length: total }, (_, i): PodUnit => (i < used ? "used" : "hot"));
}
