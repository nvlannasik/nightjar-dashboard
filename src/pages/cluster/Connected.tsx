import { useMemo } from "react";
import { LazyMap } from "../../maps/Lazy";
import { buildClusterGraph } from "../../maps/cluster-graph";
import { ClusterLegend } from "../../maps/cluster-legend";
import { Section } from "../../ui/page";
import type { Git, Ns } from "./facts";

/** The namespace as lanes: how it is reached, what serves it, what runs, and where each is declared. The map is a chunk of its own, and the table says all of it. */
export function Connected({ ns, git, to }: { ns: Ns; git: Git; to: (anchor: string) => string }) {
  const graph = useMemo(() => buildClusterGraph(ns, git), [ns, git]);
  if (graph.nodes.length === 0) return null;
  return (
    <Section title="How they are connected">
      <LazyMap load={() => import("../../maps/ClusterMap")} props={{ graph, to, label: `How the workloads of ${ns.name} are connected, as a map` }} what="The table below says the same." />
      <ClusterLegend graph={graph} />
    </Section>
  );
}
