// The Overview's three states, in the API's shape (as fixtures.ts, imported by scripts/serve-dist.mjs under
// Node's type stripping: erasable syntax only, types the only imports). Invented data.
//   drawn:  the one D/pages/Overview.html shows: 3 open, 1 waiting for approval, priced
//   real:   what a quiet month really looked like: 50 incidents, 49 critical and 1 warning, nothing open,
//           no remediation, no check, no price
//   empty:  a fresh database
import type { components } from "../api/schema";

type S = components["schemas"];
const NOW = "2026-12-22T09:00:00Z";
const MIN = 60e3, H = 60 * MIN, D = 24 * H;
const at = (ms: number): string => new Date(Date.parse(NOW) + ms).toISOString().replace(".000Z", "Z");
const page = (items: S["IncidentRow"][], total = items.length): S["IncidentPage"] => ({ items, total, capped: false, has_more: total > items.length, clusters: ["dev"] });

const row = (id: number, alertname: string, namespace: string | null, severity: string | null, createdAgo: number, resolvedAgo: number | null,
  progress: S["Progress"], root_cause: string | null = null): S["IncidentRow"] => ({ id, alertname, namespace, cluster: "dev", severity, root_cause, headline: null, cause: null,
  created_at: at(-createdAgo), fired_at: at(-createdAgo - 25 * MIN), resolved_at: resolvedAgo === null ? null : at(-resolvedAgo), progress });

// ---------- drawn ----------

export const needsRow = row(201, "KubernetesContainerOomKiller", "shop", "critical", 4 * MIN, null, { stage: "needs_you", until: at(11 * MIN) },
  "1. *Symptom:* `shop/orders-api` is OOMKilled at its `256Mi` limit — _k8s_describe_pod_\n2. *Because:* the order cache grew from `90Mi` to `251Mi` after revision 14");
export const drawnOpen: S["IncidentPage"] = page([
  row(202, "PodCrashLooping", "shop", "high", 2 * H + 25 * MIN, null, { stage: "checking", until: at(3 * MIN) }, "`shop/settlement-worker` exits at start"),
  needsRow,
  row(203, "PersistentVolumeFillingUp", "monitoring", "warning", 5 * H + 25 * MIN, null, { stage: "no_fix", until: null }, "The volume `prometheus-data` is 91% full."),
]);
export const drawnNeeds: S["IncidentPage"] = page([needsRow]);
export const drawnResolved: S["IncidentPage"] = page([
  row(190, "HighErrorRate", "shop", "critical", 20 * H, 19 * H, { stage: "fixed_by_agent", until: null }),
  row(189, "KubernetesNodeMemoryPressure", null, "medium", 26 * H, 25 * H, { stage: "cleared", until: null }),
  row(188, "CertificateExpiringSoon", "gateway", "low", 2 * D, 2 * D - 3 * H, { stage: "fixed_by_person", until: null }),
  row(187, "FluxReconciliationStalled", "flux-app", null, 4 * D, 4 * D - 2 * H, { stage: "fixed_by_person", until: null }),
  row(186, "TargetDown", "monitoring", "warning", 8 * D, 8 * D - 20 * MIN, { stage: "cleared", until: null }),
  row(185, "PodCrashLooping", "shop", "warning", 9 * D, 9 * D - H, { stage: "cleared", until: null }),
], 44);

/** The incident the amber block reads: one remediation, proposed 4 minutes ago and waiting for a yes. */
export const proposed: S["IncidentDetail"] = {
  ...needsRow, confidence: "high", rca: "", slack: null, parent_id: null, trace_url: null, has_postmortem: false, cause_others: null, changes: null, feedback: [], children: [], usage: [],
  remediations: [{ id: 301, action: "k8s_set_resources", has_backup: false, status: "proposed", approved_by: null, result: null, created_at: at(-4 * MIN), executed_at: null, check: null,
    params: { gitops: true, workload: "deployment/shop/orders-api", helmRelease: { name: "orders-api", namespace: "shop" },
      changes: [{ field: "limits.memory", from: "256Mi", to: "384Mi" }],
      reason: "Its order cache grew from 90Mi to 251Mi after revision 14, so the container is killed every few minutes and drops the orders it holds." } }],
};

// ---------- real ----------

const BUCKETS = 30;
const day = (i: number): string => new Date(Date.UTC(2026, 10, 23 + i)).toISOString().replace(".000Z", "Z");
const realCounts = [0, 0, 1, 0, 0, 0, 2, 0, 0, 0, 0, 3, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 22, 12, 8];
const REAL_TOTAL = realCounts.reduce((a, b) => a + b, 0);
const real = (count: number, i: number): S["SeriesPoint"] => ({ at: day(i), count, critical: i === 14 ? 0 : count, warning: i === 14 ? count : 0, lower: 0,
  resolved: count, mttr_ms: count ? 31 * MIN : null, checked: 0, held: 0, tokens: count * 41_000, cost_usd: null });
const alerts = ["KubernetesPodCrashLooping", "KubernetesNodeNotReady", "KubernetesDeploymentReplicasMismatch", "KubernetesContainerOomKiller",
  "KubernetesPersistentvolumeclaimPending", "KubernetesJobFailed", "KubernetesStatefulsetDown"];
export const overviewReal: S["Overview"] = {
  range: "30d", bucket: "day", series: realCounts.map(real), total: REAL_TOTAL, resolved: REAL_TOTAL, mttr_ms: 31 * MIN,
  severity: [{ severity: "critical", count: REAL_TOTAL - 1 }, { severity: "warning", count: 1 }],
  remediations: { succeeded: 0, failed: 0 }, verdicts: { recovered: 0, unchanged: 0, worse: 0, inconclusive: 0, pending: 0 }, feedback: { total: 0, resolved: 0 },
  causes: [], without_cause: 0, recurring: alerts.map((alertname, i) => ({ alertname, namespace: i % 3 === 0 ? "shop" : null, count: 20 - i * 3, last_seen: at(-(i + 1) * D) })),
  tokens: { calls: 410, input: 1_400_000, output: 650_000, cache_read: 0, cache_creation: 0, by_backend: [
    { backend: "heavy-a", model: "large-1", calls: 300, input: 1_100_000, output: 500_000, cache_read: 0, cache_creation: 0, cost_usd: null },
    { backend: "light-b", model: "small-2", calls: 110, input: 300_000, output: 150_000, cache_read: 0, cache_creation: 0, cost_usd: null }] },
  previous: { total: 4, open: 0, mttr_ms: 40 * MIN, feedback_total: 0 },
};
const longCause = "1. *Symptom:* the pod `shop/orders-api-7c9f4b6d8-x2k4p` restarts and the container exit code is `137`, which means the kernel killed it. ".repeat(5);
const realRows = Array.from({ length: 10 }, (_, i): S["IncidentRow"] =>
  row(400 - i, alerts[i % alerts.length]!, i % 3 === 0 ? "shop" : null, "critical", (i + 1) * 3 * H, (i + 1) * 3 * H - 40 * MIN, { stage: "cleared", until: null }, longCause.slice(0, 600)));
export const realOpen: S["IncidentPage"] = page([]);
export const realResolved: S["IncidentPage"] = page(realRows, REAL_TOTAL);

// ---------- empty: a fresh database ----------

export const overviewEmpty: S["Overview"] = {
  range: "30d", bucket: "day", series: Array.from({ length: BUCKETS }, (_, i) => ({ at: day(i), count: 0, critical: 0, warning: 0, lower: 0, resolved: 0, mttr_ms: null, checked: 0, held: 0, tokens: 0, cost_usd: null })),
  total: 0, resolved: 0, mttr_ms: null, severity: [], remediations: { succeeded: 0, failed: 0 }, verdicts: { recovered: 0, unchanged: 0, worse: 0, inconclusive: 0, pending: 0 },
  feedback: { total: 0, resolved: 0 }, causes: [], without_cause: 0, recurring: [], tokens: { calls: 0, input: 0, output: 0, cache_read: 0, cache_creation: 0, by_backend: [] },
  previous: { total: 0, open: 0, mttr_ms: null, feedback_total: 0 },
};
export const emptyPage: S["IncidentPage"] = page([]);
