import { Link } from "react-router";
import { rowId } from "../../maps/cluster-graph";
import { Fleet, type Standing } from "../../ui/fleet";
import { Scene } from "../../ui/scene";
import { withNames } from "../hosts/Names";
import { headline, isShort, lede, podUnits, podsPerBlock, readyWords, stateOf, whenWords, MAX_BLOCKS, type Git, type Ns, type Wl } from "./facts";

/** What stands under a workload's name: how many pods are ready, or when it runs. */
const left = (w: Wl): string => (w.desired === null && w.schedule ? whenWords(w.schedule) : readyWords(w).text);

/** Past twelve workloads the ones that are not ready come first, then as many as fit: the table has the rest. */
export function shown(ws: Wl[]): { shown: Wl[]; hidden: Wl[] } {
  if (ws.length <= MAX_BLOCKS) return { shown: ws, hidden: [] };
  const attention = (w: Wl) => stateOf(w) === "short" || stateOf(w) === "uncounted";
  const sorted = [...ws.filter(attention), ...ws.filter((w) => !attention(w))];
  return { shown: sorted.slice(0, MAX_BLOCKS), hidden: sorted.slice(MAX_BLOCKS) };
}

function Legend({ shownWs, per, hidden, to }: { shownWs: Wl[]; per: number; hidden: Wl[]; to: string }) {
  const units = new Set(shownWs.flatMap((w) => podUnits(w, per)));
  const short = hidden.filter(isShort).length;
  const allReady = hidden.every((w) => stateOf(w) === "ready");
  return (
    <ul className="nj-legend">
      {units.has("used") && <li><i data-unit="used" />ready</li>}
      {units.has("hot") && <li><i data-unit="hot" />not ready</li>}
      {units.has("unread") && <li><i data-unit="unread" />not counted</li>}
      {units.has("free") && <li><i data-unit="free" />nothing running now: none wanted, or on a schedule</li>}
      <li>one block is {per === 1 ? "one pod" : `${per} pods`}</li>
      {hidden.length > 0 && <li><Link to={to}>{hidden.length} more{allReady ? " are ready" : short > 0 ? `, ${short} not ready` : ""}</Link></li>}
    </ul>
  );
}

/** How the page opens: one sentence on the namespace, up to two things worth knowing, and a block for each pod. */
export function Night({ ns, git, to }: { ns: Ns; git: Git; to: (anchor: string) => string }) {
  const { shown: some, hidden } = shown(ns.workloads);
  const per = podsPerBlock(ns.workloads);
  const standing: Standing[] = some.map((w) => ({
    key: rowId(w), name: w.name, to: to(rowId(w)), units: podUnits(w, per), hot: isShort(w), unread: false, muted: stateOf(w) === "idle", left: left(w),
  }));
  const words = ns.workloads.length === 0 ? "No Deployment, StatefulSet, DaemonSet or CronJob stands in it." : lede(ns, git);
  return (
    <Scene title={withNames(headline(ns), [ns.name])} lede={words} foot={some.length > 0 ? <Legend shownWs={some} per={per} hidden={hidden} to={to("workloads")} /> : undefined}>
      {some.length > 0 ? <Fleet hosts={standing} /> : undefined}
    </Scene>
  );
}
