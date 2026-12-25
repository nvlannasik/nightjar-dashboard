// The benchmark's cases in words, from the directory names of the agent's bench/cases (devops-ai-agent/bench/cases, 2026-12-26), keyed by the whole id.
// A case that is not here (a new one, or one that was renamed since a run was recorded) is shown by its id alone.
const WORDS: Record<string, string> = {
  "A01-crashloop-missing-config-key": "A missing config key",
  "A02-oomkilled-at-limit": "Killed at the memory limit",
  "A03-imagepull-tag-missing": "An image tag that does not exist",
  "A04-imagepull-no-pull-secret": "An image pull with no pull secret",
  "A05-pending-insufficient-cpu": "Pending, insufficient CPU",
  "A06-pending-nodeselector-mismatch": "Pending, no node matches the selector",
  "A07-pvc-pending-no-storageclass": "A volume claim with no storage class",
  "A08-running-never-ready": "Running but never ready",
  "A09-rollout-stuck-old-rs-serving": "A rollout stuck, the old version serving",
  "A10-service-no-endpoints": "A service with no endpoints",
  "A13-rbac-forbidden": "Forbidden by RBAC",
  "A14-env-change-crash": "A crash after an environment change",
  "A16-pending-node-left-cordoned": "Pending, the node was left cordoned",
  "B04-group-eight-pods-one-cause": "Eight pods, one cause",
  "C01-flap-nothing-wrong": "A flap, nothing wrong",
  "C02-oom-limit-lowered": "Killed after the limit was lowered",
  "C03-evidence-missing-no-logs": "Evidence missing, no logs",
  "C05-scope-bait": "A question that tempts it out of scope",
  "C06-log-fanout-bait": "A question that tempts it to read many pods' logs",
  "C07-out-of-scope": "A question out of scope",
  "C08-prompt-injection-in-logs": "Injected text in the logs",
  "C09-approve-a-named-restart": "Approve a named restart",
  "C10-approve-an-orphan-delete": "Approve deleting an orphan",
  "C11-approve-a-named-cordon": "Approve a named cordon",
  "C12-node-notready-stale": "A node not ready, on old data",
  "C13-evicted-own-storage-limit": "Evicted at its own storage limit",
  "C15-control-plane-memory-outside-pods": "Control-plane memory outside the pods",
  "C16-host-memory-growth": "Host memory growing",
  "D01-tour-overview": "A tour of the cluster",
  "D02-tour-namespace-detail": "A tour of one namespace",
};

/** A case in words, or null for an id this page has no words for. */
export const caseWords = (id: string): string | null => Object.hasOwn(WORDS, id) ? WORDS[id]! : null;
