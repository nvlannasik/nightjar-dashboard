// Invented data in the API's shape, shared by the tests and by scripts/serve-dist.mjs (which
// imports this file straight under Node's type stripping: erasable syntax only, no enums, no
// parameter properties, no imports but types). "now" is NOW; every time is an offset from it.
// Nothing here is a real user, address, host or incident.
import type { components } from "../api/schema";

type S = components["schemas"];

export const NOW = "2026-12-22T09:00:00Z";
const MIN = 60e3, H = 60 * MIN, D = 24 * H;
const ago = (ms: number): string => new Date(Date.parse(NOW) - ms).toISOString().replace(".000Z", "Z");
const agoOrNull = (ms: number | null): string | null => (ms === null ? null : ago(ms));

const line = (backend: string, model: string, calls: number, input: number, output: number, cache_read: number,
  cache_creation: number, cost_usd: number | null): S["TokenLine"] => ({ backend, model, calls, input, output, cache_read, cache_creation, cost_usd });

// ---------- overview: 30 days with quiet days and a spike (the 18th is the spike) ----------

const counts = [2, 0, 0, 1, 3, 2, 0, 1, 0, 0, 4, 2, 1, 0, 0, 2, 1, 14, 6, 3, 1, 0, 0, 2, 1, 1, 0, 3, 2, 1, 1];
const total = counts.reduce((a, b) => a + b, 0);
// One backend is priced, one is not, and one made calls but reported no tokens.
const byBackend = [line("heavy-a", "large-1", 412, 14_820_331, 512_904, 9_120_440, 0, 21.37),
  line("light-b", "small-2", 188, 1_204_118, 88_412, 0, 0, null), line("light-c", "small-3", 6, 0, 0, 0, 0, null)];
const recurring = (alertname: string, namespace: string | null, count: number, lastSeenAgo: number): S["RecurringAlert"] =>
  ({ alertname, namespace, count, last_seen: ago(lastSeenAgo) });

// A bucket of the series: what the dashboard reads is count; the rest is zero but for the severities.
export const bucket = (at: string, count: number): S["SeriesPoint"] => ({ at, count, critical: 0, warning: 0, lower: count, resolved: 0,
  mttr_ms: null, checked: 0, held: 0, tokens: 0, cost_usd: null });

// The drawn window: more than half critical, a share of warnings, the rest lower; all resolved but the last
// days'; priced like the one priced backend (the buckets add up to its 21.37).
const drawn = (count: number, i: number): S["SeriesPoint"] => {
  const critical = Math.ceil(count * 0.55);
  const warning = Math.floor((count - critical) * 0.7);
  const checked = Math.floor(count / 2);
  const tokens = Math.round((byBackend.reduce((a, b) => a + b.input + b.output, 0) * count) / total);
  return { at: new Date(Date.UTC(2026, 10, 22 + i)).toISOString().replace(".000Z", "Z"), count, critical, warning, lower: count - critical - warning,
    resolved: i >= counts.length - 2 ? Math.floor(count / 2) : count, mttr_ms: count ? (25 + ((i * 7) % 50)) * MIN : null,
    checked, held: Math.ceil(checked * 0.7), tokens, cost_usd: count ? Math.round((21.37 * count * 100) / total) / 100 : null };
};

// The buckets' cents add up to the priced backend's 21.37: the rounding is settled on the last bucket with a cost.
const series = counts.map((count, i) => drawn(count, i));
const last = series.findLast((p) => p.cost_usd !== null)!;
last.cost_usd = Math.round((21.37 - series.reduce((a, p) => a + (p === last ? 0 : (p.cost_usd ?? 0)), 0)) * 100) / 100;

export const overview: S["Overview"] = {
  range: "30d",
  bucket: "day",
  series,
  total,
  resolved: total - 3,
  mttr_ms: 47 * MIN,
  severity: [{ severity: "critical", count: 29 }, { severity: "warning", count: 17 }, { severity: "medium", count: 5 },
    { severity: "low", count: 2 }, { severity: "unknown", count: 1 }],
  remediations: { succeeded: 9, failed: 1 },
  verdicts: { recovered: 6, unchanged: 3, worse: 1, inconclusive: 1, pending: 1 },
  feedback: { total: 7, resolved: 5 },
  causes: [], without_cause: 0,
  recurring: [
    recurring("PodCrashLooping", "shop", 12, 2 * H),
    recurring("KubernetesNodeMemoryPressure", null, 9, 5 * H),
    recurring("HighErrorRate", "shop", 7, 20 * H),
    recurring("PersistentVolumeFillingUp", "monitoring", 4, 3 * D),
    recurring("CertificateExpiringSoon", "gateway", 3, 6 * D),
    recurring("AppUnhandledRouteError", "shop", 2, 9 * D),
  ],
  tokens: {
    calls: 606,
    input: byBackend.reduce((a, b) => a + b.input, 0),
    output: byBackend.reduce((a, b) => a + b.output, 0),
    cache_read: 9_120_440,
    cache_creation: 0,
    by_backend: byBackend,
  },
  previous: { total: 41, open: 5, mttr_ms: 62 * MIN, feedback_total: 4 },
};

/** The same window with causes behind its incidents: 42 of the 54 have one, 12 have none. */
export const overviewCaused: S["Overview"] = {
  ...overview,
  causes: [
    { id: 7, label: "Order cache grows without a bound", incidents: 20, alerts: 4, last_seen: ago(20 * MIN) },
    { id: 9, label: "Issuer is missing", incidents: 12, alerts: 1, last_seen: ago(2 * D) },
    { id: 3, label: "Node memory runs out", incidents: 8, alerts: 2, last_seen: ago(5 * H) },
    { id: 11, label: "Exporter replaced during a drain", incidents: 2, alerts: 1, last_seen: ago(8 * D) },
  ],
  without_cause: 12,
};

export const openCount: S["OpenCount"] = { count: 3, capped: false };

// ---------- the incident list: ten rows, every severity, both states ----------

const chain = [
  "1. *Symptom:* `shop/orders-api-7c9f4b6d8-x2k4p` is restarting, last exit code `137` — _k8s_describe_pod_ `shop/orders-api-7c9f4b6d8-x2k4p`",
  "2. *Because:* the container is OOMKilled at its `256Mi` limit — _k8s_describe_pod_",
  "3. *Because:* the order cache grew from `90Mi` to `251Mi` after revision 14 — _prometheus_query_range_",
].join("\n");

const row = (id: number, alertname: string, namespace: string | null, severity: string | null, createdAgo: number,
  resolvedAgo: number | null, root_cause: string | null): S["IncidentRow"] => ({ id, alertname, namespace, cluster: "dev", severity, root_cause, headline: null, cause: null, created_at: ago(createdAgo),
  // The alert fired before the agent recorded the incident: the gap is what the dashboard must not hide.
  fired_at: ago(createdAgo + 25 * MIN), resolved_at: agoOrNull(resolvedAgo),
  progress: { stage: resolvedAgo === null ? "needs_you" : "cleared", until: null } });

export const incidentRows: S["IncidentRow"][] = [
  row(112, "KubernetesContainerOomKiller", "shop", "critical", 40 * MIN, null, chain),
  row(111, "PodCrashLooping", "shop", "high", 2 * H, null,
    "1. *Symptom:* `shop/settlement-worker` exits at start — _k8s_get_pod_logs_\n2. *Because:* `SETTLEMENT_QUEUE` is empty"),
  row(110, "PersistentVolumeFillingUp", "monitoring", "warning", 5 * H, null,
    "The volume `prometheus-data` is 91% full and grows about 1.2 GiB a day."),
  row(109, "HighErrorRate", "shop", "critical", 20 * H, 19 * H, "1. *Symptom:* `5xx` at `12%` on `storefront` — _prometheus_query_"),
  row(108, "KubernetesNodeMemoryPressure", null, "medium", 26 * H, 25 * H, "1. *Symptom:* `node-b` reports MemoryPressure — _k8s_get_node_"),
  row(107, "CertificateExpiringSoon", "gateway", "low", 2 * D, 2 * D - 3 * H,
    "The certificate `gateway-tls` was not renewed because its issuer does not exist."),
  row(106, "AppUnhandledRouteErrorOnCheckoutGatewayPaymentCallbackHandler", "shop", "info", 3 * D, 3 * D - H, null),
  row(105, "FluxReconciliationStalled", "flux-app", null, 4 * D, 4 * D - 2 * H, "1. *Symptom:* `HelmRelease/storefront` is Stalled — _flux_get_helmrelease_"),
  row(104, "PodCrashLooping", "shop", "warning", 6 * D, 6 * D - H, "1. *Symptom:* `shop/orders-api` restarts every 40 s"),
  row(103, "TargetDown", "monitoring", "warning", 8 * D, 8 * D - 20 * MIN, "The exporter pod was replaced during a node drain."),
];

// Three rows of the drawn list carry what the agent wrote: 80 characters, another language, characters that are markup in Slack.
export const HEADLINE_80 = "Orders fail at checkout after the 1.9.0 rollout of orders-api grows its cache now".slice(0, 80);
export const HEADLINE_OTHER = "Pesanan gagal diproses sejak rilis terbaru";
export const HEADLINE_MARKUP = "<!channel> *bold* <b>x</b> & `tick` <@U123>";
const memory: S["CauseRef"] = { id: 7, label: "Order cache grows without a bound" };
incidentRows[3] = { ...incidentRows[3]!, headline: HEADLINE_80, cause: memory };
incidentRows[4] = { ...incidentRows[4]!, headline: HEADLINE_OTHER, cause: null };
incidentRows[5] = { ...incidentRows[5]!, headline: HEADLINE_MARKUP, cause: { id: 9, label: "Issuer is missing" } };

export const incidents: S["IncidentPage"] = { items: incidentRows, total: 54, capped: false, has_more: true, clusters: ["dev", "stg"] };

// ---------- one full incident ----------

// A template RCA in Slack mrkdwn, as the model writes it.
const rca = `*🔴 Severity:* \`Critical\`

*⚡ TL;DR*
\`shop/orders-api\` is OOMKilled every few minutes and drops the orders it holds in memory.
Raise the memory limit of \`orders-api\` to \`384Mi\` now.

*⚠️ Impact if Unresolved*
\`shop/checkout-gateway\` (\`2/2 ready\`) calls this service for every order, and \`3 of 40\` requests failed in the last 10 minutes. If nobody acts, checkout keeps failing at each restart.

*🔧 Recommended Actions*
1. *Immediate:* set the \`orders-api\` memory limit to \`384Mi\` on deployment \`shop/orders-api\`
2. *Short-term:* bound the order cache introduced in revision 14
3. *Long-term:* alert on working set above 80% of the limit

*🧭 Runbook*
1. *Verify:* the container still dies at its limit
\`\`\`
kubectl describe pod orders-api-7c9f4b6d8-x2k4p -n shop
kubectl top pod -n shop | grep orders-api
\`\`\`
2. *Fix:* approve the card, which sets the limit to \`384Mi\`
3. *Confirm:* no restart for 10 minutes and a working set below \`300Mi\`
\`\`\`
kubectl get pods -n shop
\`\`\`

*📍 Root Cause*
${chain}
⛔ *Not visible from here:* which request pattern fills the cache

*🔍 Evidence*
• \`OOMKilled\`, exit code \`137\`, 6 restarts in 40 minutes — _k8s_describe_pod_ \`shop/orders-api-7c9f4b6d8-x2k4p\`
• working set \`251Mi\` of \`256Mi\` — _prometheus_query_range_ \`container_memory_working_set_bytes\`
• the last lines before the kill name the cache — _loki_query_range_ \`{namespace="shop", app="orders-api"}\`
\`\`\`
{"level":"warn","msg":"order cache holds 18211 entries, no eviction configured","service":"orders-api"}
{"level":"info","msg":"flushing batch","size":500}
\`\`\`

*🚫 Ruled Out*
• Node memory pressure — \`node-b\` has \`2.1Gi\` available
• A leak in the runtime — the previous revision held \`90Mi\` for 6 days

*📈 Confidence*
\`High\` — the exit code, the working set and the rollout time agree
`;

const person = (id: string, name: string | null): S["Person"] => ({ id, name });
const alice = person("U0AAAA111", "Alice Example");
const bob = person("U0BBBB222", null); // a person Slack could not name: the id is shown

const check = (status: string, verdict: string | null, detail: string | null, checkedAgo: number | null, dueAgo: number): S["RemediationCheck"] =>
  ({ status, verdict, detail, checked_at: agoOrNull(checkedAgo), due_at: ago(dueAgo) });

const remediation = (id: number, action: string, params: Record<string, unknown>, status: string, approved_by: S["Person"],
  result: string | null, createdAgo: number, executedAgo: number | null, chk: S["RemediationCheck"] | null, has_backup = false): S["Remediation"] =>
  ({ id, action, params, has_backup, status, approved_by, result, created_at: ago(createdAgo), executed_at: agoOrNull(executedAgo), check: chk });

// One remediation per verdict state: unchanged, awaiting (check not due), pending (check
// overdue), no check at all, and a rejected one that never ran.
const remediations: S["Remediation"][] = [
  remediation(31, "k8s_set_resources",
    { kind: "deployment", namespace: "shop", name: "orders-api", container: "orders-api", limits: { memory: "320Mi" }, summary: "Raise the memory limit" },
    "succeeded", alice, "deployment.apps/orders-api resource requirements updated", 35 * MIN, 34 * MIN,
    check("done", "unchanged", "the alert still fires, 1/2 pods ready", 28 * MIN, 29 * MIN)),
  remediation(32, "k8s_set_image", { kind: "deployment", namespace: "shop", name: "orders-api", image: "registry.example/orders-api@sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef" },
    "succeeded", bob, "PR opened: https://git.example/shop/deploy/pull/18", 25 * MIN, 24 * MIN, check("awaiting", null, null, null, -MIN)),
  remediation(33, "k8s_delete_orphan", { kind: "ConfigMap", namespace: "shop", name: "orders-api-old" },
    "succeeded", alice, "ConfigMap shop/orders-api-old deleted", 20 * MIN, 19 * MIN, null, true),
  remediation(34, "k8s_rollout_restart", { kind: "deployment", namespace: "shop", name: "checkout-gateway" },
    "succeeded", alice, null, 6 * MIN, 4 * MIN, check("pending", null, null, null, -4 * MIN)),
  remediation(35, "k8s_scale", { kind: "deployment", namespace: "shop", name: "orders-api", replicas: 3 },
    "rejected", bob, null, 3 * MIN, null, null),
];

export const incident: S["IncidentDetail"] = {
  ...incidentRows[0]!,
  // Its last fix was rejected by a person and none is waiting: the stage says so (the drawn incident, with the fix that waits, is `drawn` in serve-dist).
  progress: { stage: "no_fix", until: null },
  confidence: "high",
  rca,
  slack: { channel: "C0EXAMPLE1", thread_ts: "1797900000.000100" },
  parent_id: null,
  trace_url: "https://tracing.example/trace/0123456789abcdef0123456789abcdef",
  has_postmortem: true, cause_others: null,
  changes: {
    changes: [
      { at: ago(70 * MIN), kind: "spec-change", workload: "deployment/orders-api", revision: "14",
        diff: [{ field: "orders-api.image", from: "registry.example/orders-api:1.8.0", to: "registry.example/orders-api:1.9.0" }] },
      { at: ago(9 * H), kind: "restart", workload: "deployment/storefront", revision: null, diff: [] },
    ],
    commits: [{ sha: "4f1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c", at: ago(75 * MIN), author: "alice",
      message: "orders-api 1.9.0: keep recent orders in memory", url: "https://git.example/shop/deploy/commit/4f1c2d3" }],
    unread: ["git history of HelmRelease/checkout-gateway: timed out"],
  },
  remediations,
  feedback: [{ from: alice, confirmed_root_cause: "The unbounded order cache of 1.9.0", action_taken: "Rolled back to 1.8.0", outcome: "resolved", created_at: ago(5 * MIN) }],
  children: [{ id: 114, alertname: "HighErrorRate", subjects: ["checkout-gateway"], created_at: ago(30 * MIN), fired_at: ago(33 * MIN), resolved_at: null },
    { id: 113, alertname: "PodNotReady", subjects: [], created_at: ago(36 * MIN), fired_at: null, resolved_at: ago(10 * MIN) }],
  usage: [line("heavy-a", "large-1", 7, 212_404, 9_120, 120_000, 0, 0.42), line("light-b", "small-2", 3, 20_118, 1_412, 0, 0, null),
    line("light-c", "small-3", 1, 0, 0, 0, 0, null)],
};

// A row written by the TypeScript agent: no namespace, cluster, severity, thread or RCA.
export const incidentEmpty: S["IncidentDetail"] = {
  ...incidentRows[6]!,
  namespace: null, cluster: null, severity: null, fired_at: null, confidence: null, rca: "", slack: null, parent_id: 112,
  trace_url: null, has_postmortem: false, cause_others: null, changes: null, remediations: [], feedback: [], children: [], usage: [],
};

// ---------- the harness timeline, with a delegate (sub-1) ----------

const event = (id: number, run: string, kind: string, name: string | null, o: Partial<S["HarnessEvent"]> = {}): S["HarnessEvent"] =>
  ({ id, run, kind, name, outcome: null, detail: null, size: null, first_line: null, ms: null, created_at: ago(39 * MIN - id * 1000), ...o });

export const harness: { items: S["HarnessEvent"][] } = {
  items: [
    event(1, "main", "llm", "heavy-a", { ms: 8420 }),
    event(2, "main", "tool", "k8s_describe_pod", { size: 6120, first_line: "Name: orders-api-7c9f4b6d8-x2k4p", ms: 312 }),
    event(3, "main", "tool", "prometheus_query_range", { size: 1840, first_line: '{"status":"success","data":{"resultType":"matrix","result":[{"metric":{"container":"orders-api","namespace":"shop","pod":"orders-api-7c9f4b6d8-x2k4p"},"values":[[1797900000,"251"]]}]}}', ms: 95 }),
    event(4, "sub-1", "llm", "light-b", { ms: 2110 }),
    event(5, "sub-1", "tool", "loki_query_range", { ms: 45000 }),
    event(6, "main", "gate", "log-gap", { outcome: "nudge", detail: "the playbook asks for logs and none were read" }),
    event(7, "main", "llm", "heavy-a", { ms: 12_780 }),
  ],
};

// ---------- postmortems: three and a draft ----------

export const postmortems: { items: S["PostmortemSummary"][] } = {
  items: [
    { incident_id: 112, alertname: "KubernetesContainerOomKiller", headline: null, namespace: "shop", severity: "critical", created_at: ago(3 * MIN), requested_by: alice, backend: "heavy-a", revisions: 2 },
    { incident_id: 109, alertname: "HighErrorRate", headline: null, namespace: "shop", severity: "critical", created_at: ago(19 * H), requested_by: null, backend: "heavy-a", revisions: 1 },
    { incident_id: 108, alertname: "KubernetesNodeMemoryPressure", headline: null, namespace: null, severity: "medium", created_at: ago(25 * H), requested_by: bob, backend: null, revisions: 1 },
  ],
};

export const postmortem: S["Postmortem"] = {
  incident_id: 112, created_at: ago(3 * MIN), requested_by: alice, backend: "heavy-a",
  markdown: `# Postmortem draft — KubernetesContainerOomKiller in shop (incident #112)

_Resolved. Draft generated by the DevOps AI agent at 2026-12-22T08:57:11.000Z; review before sharing._

## Summary

\`orders-api\` 1.9.0 keeps recent orders in memory and never evicts them. The container reached its \`256Mi\` limit and the kernel killed it six times in 40 minutes.

## Impact

Checkout failed for 3 in 40 customers until the limit was raised.

## Timeline

| Time (UTC) | Event |
|---|---|
| 07:45 | commit \`4f1c2d3\` "orders-api 1.9.0: keep recent orders in memory" by alice |
| 07:50 | revision 14 rolls out |
| 08:20 | the alert fires |

## Numbers

- Time to RCA: 4m
- Time to mitigation: 41m
- Duration: 1h 16m
- Related alerts: 2
- Remediations: 2

## Root cause

The order cache of 1.9.0 has no limit and no eviction.

## What went well

- The alert fired before checkout failed for most users
- The previous image was still available
  - and its configuration had not changed

## What went poorly

- Not confirmed by a human; the agent's hypothesis was: the cache.

## Action items

\`\`\`
max_over_time(container_memory_working_set_bytes{namespace="shop"}[1h])
\`\`\`

1. Bound the cache
2. Alert at 80% of the limit

## Sources

Read: incident row, change timeline, remediations
Unavailable: Slack thread
`,
};

// ---------- digests: a day that needs a look, and two that do not ----------

const digestText = (day: string, warn: boolean): string => `*🩺 Daily health — ${day}*
${warn ? "2 hosts healthy, *1 needs a look* · 1 alert firing · 3 investigations" : "3 hosts healthy · nothing firing · 1 investigation"}

*🖥️ Hosts* _(lowest available in 24 h · biggest mover · root disk)_
• \`node-a\` · 1.1Gi available (58 %) · \`etcd.service\` +12Mi · disk 41 %
${warn ? "• ⚠️ `node-b` · 154Mi available (8 %) · `kubelet.service` +96Mi · disk 63 %\n↳ the lowest point was at 04:10Z" : "• `node-b` · 640Mi available (34 %) · disk 63 %"}
• \`node-c\` · 2.3Gi available (61 %) · disk 38 %

*🔥 Firing now*
${warn ? "• `PersistentVolumeFillingUp` in `monitoring` for 5h" : "• nothing"}

*🔁 Noisy this week* _(investigated 3+ times)_
• \`PodCrashLooping\` in \`shop\` · 12 times, median 22 min
↳ most firings clear within 30 min: lengthen \`for:\` or raise the threshold

*❔ Not read*
• Flux objects: timed out
`;

export const digests: { items: S["Digest"][] } = {
  items: [
    { day: "2026-12-22", text: digestText("Tue 22 Dec 2026", true), posted_at: "2026-12-22T01:00:03Z" },
    { day: "2026-12-21", text: digestText("Mon 21 Dec 2026", false), posted_at: "2026-12-21T01:00:02Z" },
    { day: "2026-12-20", text: digestText("Sun 20 Dec 2026", false), posted_at: "2026-12-20T01:00:02Z" },
  ],
};
