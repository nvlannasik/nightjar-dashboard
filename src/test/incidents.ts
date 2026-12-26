// One incident page in the shapes it really has (fixtures.ts imports no values, as this: scripts/serve-dist.mjs runs
// both under Node's type stripping). Invented data.
//   real:    what most incidents are: a long analysis in the model's own template, no fix, no reply, one thread, two backends without a price
//   waiting: a direct fix (restart the deployment) proposed 4 minutes ago, 11 minutes to decide
import type { components } from "../api/schema";

type S = components["schemas"];
const NOW = "2026-12-22T09:00:00Z";
const MIN = 60e3, H = 60 * MIN;
const ago = (ms: number): string => new Date(Date.parse(NOW) - ms).toISOString().replace(".000Z", "Z");

export const realRca = `*🔴 Severity:* \`Critical\`

*⚡ TL;DR*
\`shop/checkout-gateway\` answers \`504\` for about one request in eight because \`orders-api\` takes longer than the \`50ms\` the gateway waits for it, since the first pod of \`orders-api\` has been restarting every few minutes after revision 14 of its release. Raise the memory limit of \`orders-api\` to \`384Mi\` now.
The gateway keeps retrying, so the failures come in bursts of a few seconds. The second pod is healthy and carries the load meanwhile.
A new revision should bound the order cache; the limit only buys time.

*⚠️ Impact if Unresolved*
• Customers see a failed checkout one time in eight, and a retry usually works.
• Every restart of \`orders-api\` drops the orders it holds in memory, about \`180\` per restart.
• The gateway's retry budget is spent faster, so a second slow dependency would take checkout down.
• The error budget of the checkout objective is used up in about \`6h\` at this rate.
• On-call is paged again at each burst until somebody acts.

*🔧 Recommended Actions*
1. *Immediate:* raise the memory limit of \`orders-api\` from \`256Mi\` to \`384Mi\` and let the deployment roll
2. *Short-term:* bound the order cache that revision 14 introduced, or return to \`1.8.0\` until it is bounded
3. *Long-term:* alert at \`80%\` of the limit and add a load test that holds the cache full for ten minutes

*🧭 Runbook*
1. *Verify:* the container is killed at its limit and not by the node
\`\`\`
kubectl describe pod orders-api-7c9f4b6d8-x2k4p -n shop | grep -A5 "Last State"
kubectl top pod -n shop | grep orders-api
\`\`\`
2. *Fix:* set the limit and wait for the rollout
\`\`\`
kubectl set resources deployment/orders-api -n shop -c orders-api --limits=memory=384Mi
kubectl rollout status deployment/orders-api -n shop --timeout=180s
\`\`\`
3. *Confirm:* no restart for ten minutes and a working set under \`300Mi\`
\`\`\`
kubectl get pods -n shop -l app=orders-api
\`\`\`

*📍 Root Cause*
1. *Symptom:* \`checkout-gateway\` returns \`504\` for \`12%\` of its requests to \`orders-api\` since \`08:02\` — _prometheus_query_range_ \`rate(http_requests_total{service="checkout-gateway",code="504"}[5m])\`
2. *Because:* \`orders-api\` answers in more than \`50ms\` while one of its two pods restarts, and the gateway gives up at \`GATEWAY_TIMEOUT_MS=50\` — _loki_query_range_ \`{namespace="shop", app="checkout-gateway"} |= "timeout"\`
3. *Because:* the pod \`orders-api-7c9f4b6d8-x2k4p\` was OOMKilled \`6\` times in 40 minutes at its \`256Mi\` limit, last exit code \`137\` — _k8s_describe_pod_ \`shop/orders-api-7c9f4b6d8-x2k4p\`
4. *Because:* the order cache that revision 14 introduced has no eviction and grew from \`90Mi\` to \`251Mi\`, which is the whole working set under the limit — _prometheus_query_range_ \`container_memory_working_set_bytes{pod=~"orders-api.*"}\`

*🔍 Evidence*
• *Fact:* \`504\` rate of \`checkout-gateway\` is \`12%\` over the last 10 minutes — _prometheus_query_ \`sum(rate(http_requests_total{code="504"}[10m]))\`
• *Fact:* the gateway log has \`upstream timeout after 50ms\` 212 times in 10 minutes — _loki_query_range_ \`{app="checkout-gateway"}\`
• *Fact:* \`orders-api\` has 2 pods, one ready and one restarting — _k8s_list_pods_ \`shop\`
• *Fact:* last state of the pod is \`OOMKilled\`, exit code \`137\`, limit \`256Mi\` — _k8s_describe_pod_ \`shop/orders-api-7c9f4b6d8-x2k4p\`
• *Fact:* working set peaked at \`251Mi\` before each kill — _prometheus_query_range_ \`container_memory_working_set_bytes\`
• *Fact:* the working set was \`90Mi\` before revision 14 and never above \`120Mi\` — _prometheus_query_range_ \`container_memory_working_set_bytes\`
• *Fact:* revision 14 rolled out at \`07:48\` with image \`orders-api:1.9.0\` — _k8s_rollout_history_ \`deployment/orders-api\`
• *Fact:* the commit of 1.9.0 says "keep recent orders in memory" — _git_history_ \`HelmRelease/orders-api\`
• *Fact:* the node has \`2.1Gi\` of memory available — _k8s_describe_node_ \`node-b\`
• *Fact:* no other pod of the namespace restarted — _k8s_list_pods_ \`shop\`
• *Fact:* the last lines before a kill say the cache holds \`18211\` entries — _loki_query_range_ \`{app="orders-api"}\`
• *Fact:* the alert \`KubernetesContainerOomKiller\` fired at \`07:55\` — _alertmanager_alerts_ \`shop\`

*🚫 Ruled Out*
• Node memory pressure — \`node-b\` has \`2.1Gi\` available and reports no pressure
• A leak in the runtime — the previous revision held \`90Mi\` for six days
• A slow database — query time of \`orders-api\` stayed at \`4ms\` through every burst
• A network problem — the other service on \`node-b\` shows no errors
• A bad image — the same digest ran for six days of staging traffic
• The gateway's own change — its last rollout was three days ago

*📈 Confidence*
\`High\` — the exit code, the working set and the rollout time agree
`;

const line = (backend: string, model: string, calls: number, input: number, output: number): S["TokenLine"] =>
  ({ backend, model, calls, input, output, cache_read: 0, cache_creation: 0, cost_usd: null });

/** An incident a day old, fired and resolved, with nothing else recorded: no fix, no reply, no change, no merged alert. */
export const real: S["IncidentDetail"] = {
  id: 301, alertname: "KubernetesContainerOomKiller", namespace: "shop", cluster: "dev", severity: "critical", confidence: "high", headline: null, cause: null, cause_others: null,
  created_at: ago(5 * H + 36 * MIN), fired_at: ago(6 * H), resolved_at: ago(4 * H + 24 * MIN), progress: { stage: "cleared", until: null },
  rca: realRca, slack: { channel: "C0EXAMPLE1", thread_ts: "1797900000.000100" }, parent_id: null, trace_url: null, has_postmortem: false,
  changes: null, remediations: [], feedback: [], children: [], usage: [line("heavy-a", "large-1", 9, 180_400, 7_200), line("light-b", "small-2", 4, 31_000, 2_100)],
};

/** A direct fix, proposed 4 minutes ago, with 11 minutes left to decide. */
export const waiting: S["IncidentDetail"] = {
  ...real, id: 302, created_at: ago(40 * MIN), fired_at: ago(65 * MIN), resolved_at: null, progress: { stage: "needs_you", until: new Date(Date.parse(NOW) + 11 * MIN).toISOString().replace(".000Z", "Z") },
  remediations: [{
    id: 501, action: "k8s_set_resources", has_backup: false, status: "proposed", approved_by: null, result: null, created_at: ago(4 * MIN), executed_at: null, check: null,
    params: { kind: "deployment", namespace: "shop", name: "orders-api", container: "orders-api", memory_limit: "384Mi", reason: "Its order cache grew from 90Mi to 251Mi, so the container is killed at its limit." },
  }],
};

/** An alert the agent merged into another incident: its analysis is the line the agent stores for it. */
export const merged: S["IncidentDetail"] = {
  ...real, id: 303, parent_id: 301, rca: "Merged into the incident in this thread (same node).", confidence: null, fired_at: ago(5 * H + 50 * MIN), created_at: ago(5 * H + 40 * MIN),
  resolved_at: ago(4 * H + 24 * MIN), progress: { stage: "merged", until: null }, usage: [], slack: { channel: "C0EXAMPLE1", thread_ts: "1797900000.000100" },
};
