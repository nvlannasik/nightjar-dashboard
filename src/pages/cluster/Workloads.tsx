import { fmtElapsed } from "../../lib/format";
import { useNow } from "../../lib/useNow";
import { rowId } from "../../maps/cluster-graph";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHead } from "../../ui/table";
import { bareServices, reachedAt, type Line } from "./reach";
import { declared, readyWords, stateOf, shortImage, unmanaged, type Declared, type Git, type Ns, type Wl } from "../../lib/cluster";

/** What someone acts on first: short of the pods it wants, then what is not managed by Flux or Helm, then the rest as the namespace lists them. */
export const byAttention = (ws: Wl[]): Wl[] => {
  const rank = (w: Wl) => (["short", "uncounted"].includes(stateOf(w)) ? 0 : unmanaged(w) ? 1 : 2);
  return ws.map((w, i) => ({ w, i })).sort((a, b) => rank(a.w) - rank(b.w) || a.i - b.i).map((x) => x.w);
};

function Where({ d }: { d: Declared }) {
  switch (d.kind) {
    case "git": return <><span className="nj-mono">{d.where}</span>{d.says && <> <span className="nj-bad nj-small">{d.says}</span></>}</>;
    case "unmanaged": return <span>not managed by Flux or Helm</span>;
    case "not-found": return <span className="nj-muted">no line for it found in Git</span>;
    case "release": return <span className="nj-muted">in <span className="nj-mono" translate="no">{d.name}</span></span>;
    case "not-read": return <span className="nj-muted">Git was not read</span>;
    case "reading": return <span className="nj-muted">Reading Git</span>;
    case "kustomization": return <>Kustomization <span className="nj-mono" translate="no">{d.by}</span>{d.where && <> <span className="nj-mono">{d.where}</span></>}</>;
    case "helm": return <span className="nj-muted">a Helm release, not managed by Flux</span>;
  }
}

function Reach({ lines }: { lines: Line[] }) {
  if (lines.length === 0) return <span className="nj-muted">no Service lists it</span>;
  return <ul className="nj-flags">{lines.map((l) => <li key={l.text} className="nj-mono" translate="no">{l.href ? <a className="nj-link" href={l.href} target="_blank" rel="noopener noreferrer">{l.text}<span className="nj-sr">, opens in a new tab</span></a> : l.text}</li>)}</ul>;
}

/** The table: every workload with what it runs and where it is declared, the ones that are not ready first. */
export function Workloads({ ns, git }: { ns: Ns; git: Git }) {
  return (
    <Table label={`Workloads in ${ns.name}`}>
      <TableHeader><TableRow><TableHead>Workload</TableHead><TableHead>Ready</TableHead><TableHead>Image</TableHead><TableHead>Reached at</TableHead><TableHead>Declared in</TableHead></TableRow></TableHeader>
      <TableBody>
        {byAttention(ns.workloads).map((w) => {
          const ready = readyWords(w);
          return (
            <TableRow key={rowId(w)} id={rowId(w)}>
              <TableRowHead><span translate="no">{w.name}</span><small className="nj-muted">{w.kind}</small></TableRowHead>
              <TableCell label="Ready"><span className={ready.bad ? "nj-bad nj-medium" : ready.quiet ? "nj-muted" : undefined}>{ready.text}</span></TableCell>
              <TableCell label="Image">
                {w.images.length === 0 ? <span className="nj-muted">none listed</span>
                  : w.images.map((img, i) => <span key={i} className="nj-mono nj-image" title={img} translate="no">{shortImage(img)}</span>)}
              </TableCell>
              <TableCell label="Reached at"><Reach lines={reachedAt(ns, w)} /></TableCell>
              <TableCell label="Declared in"><Where d={declared(w, ns.name, git)} /></TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

/** How old the Git half of the table is: the agent hands out a model of any age, and builds a new one behind it. */
export function GitAge({ git }: { git: Git }) {
  const now = useNow();
  const at = git.state === "read" && git.model.snapshot.repo_revision !== null ? Date.parse(git.model.snapshot.at) : NaN;
  if (!Number.isFinite(at)) return null;
  return <p className="nj-muted nj-small">Git as of {fmtElapsed(Math.max(0, now.getTime() - at))} ago</p>;
}

/** The Services that no workload of the namespace stands behind: the table has no row for them, so a line under it does. */
export function BareServices({ ns }: { ns: Ns }) {
  const bare = bareServices(ns);
  if (bare.length === 0) return null;
  return <p className="nj-muted nj-small">{bare.length === 1 ? "A Service" : "Services"} with no workload here: <span translate="no">{bare.join("; ")}</span>.</p>;
}
