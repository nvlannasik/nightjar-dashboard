// The five states every sentence about hosts is checked against, side by side (the agent leaves a flag out for what it could not read).
import type { components } from "../api/schema";
import { fleetReal } from "./hosts";

type S = components["schemas"];
const real = (): S["Fleet"] => structuredClone(fleetReal);
const cardsOf = (f: S["Fleet"]) => f.clusters.flatMap((g) => g.cards);

/** All three hosts read, nothing flagged. */
export const allRead = (): S["Fleet"] => real();

/** Postgres was slow: the host rows could not be read, so no card has a report and no flag says so. */
export const noHostRows = (): S["Fleet"] => {
  const f = real();
  for (const c of cardsOf(f)) { c.host = null; c.agent = null; c.budget = null; c.lowest_7d = []; }
  f.unread = ["hosts: the host rows could not be read"];
  return f;
};

/** The k3s API was down: dev did not answer, the reports are there, no card has its Kubernetes half. */
export const k8sNotRead = (): S["Fleet"] => {
  const f = real();
  Object.assign(f.clusters[0]!, { reachable: false, note: "k8s_list_nodes: did not answer within 12s", holders: [] });
  for (const c of cardsOf(f)) { c.k8s = null; c.pods = null; c.budget = null; c.control_plane = false; }
  f.unread = ["dev: k8s_list_nodes: did not answer within 12s"];
  return f;
};

/** One host's last snapshot is six hours old: the agent flags it. */
export const oldSnapshot = (): S["Fleet"] => {
  const f = real();
  const c = cardsOf(f)[2]!;
  Object.assign(c.host!, { age_seconds: 21_600, stale: true });
  c.flags = [{ text: "snapshot 21600s old", tone: "warning" }];
  return f;
};

/** The hosts name a cluster the agent has no registry entry for: host half only, Kubernetes never asked. */
export const notInRegistry = (): S["Fleet"] => {
  const f = real();
  Object.assign(f.clusters[0]!, { name: "stg", reachable: false, note: "not in the agent's cluster registry (MCP_LOCAL_CLUSTER / MCP_*_CLUSTERS)", holders: [] });
  for (const c of cardsOf(f)) { c.cluster = "stg"; c.k8s = null; c.pods = null; c.budget = null; c.control_plane = false; }
  return f;
};
