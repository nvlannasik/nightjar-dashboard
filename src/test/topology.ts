// Invented wiring in the API's shape, for the topology page's tests and for scripts/serve-dist.mjs (erasable syntax only,
// no imports but types). Four agents: the drawn one (a router with two backends, one of them private), a plain one (one
// provider, 70 tools), one whose tool list could not be read, and one with long names.
import type { components } from "../api/schema";

type S = components["schemas"];

const node = (n: Partial<S["TopologyNode"]> & Pick<S["TopologyNode"], "label">): S["TopologyNode"] => ({
  id: null, detail: "", meta: "", configured: true, icon: null, children: [], ...n,
});
const TABLES = ["incidents", "remediations", "checks", "digests", "vm_hosts", "vm_host_history"].map((label, i) => ({ id: null, label, detail: `00${i + 1}_${label}.sql` }));
const KEYS = [{ id: null, label: "memory:*", detail: "conversation history, per Slack thread" }, { id: null, label: "alert:*", detail: "alert counters" }];
const RESPONSE = { id: "sqs-response", label: "shop-llm-response.fifo", detail: "responses in, routed by requestId" };

const slack = (channel = "C0SHOP"): S["TopologyNode"] => node({
  label: "Slack", detail: `channel ${channel}`, meta: "bot token set, socket mode (app token set)", icon: "chat",
});
const alertmanager = node({ label: "Alertmanager", detail: "POST /alert on :3000", meta: "webhook token set", icon: "bell" });
const postgres = node({ label: "Postgres (incident memory)", detail: "postgres:5432/shop", meta: "ssl require", icon: "db", children: TABLES });
const redis = node({ label: "Redis (conversation memory)", detail: "redis:6379 db 0", meta: "tls off", icon: "cache", children: KEYS });
const worker = (queues: string[], configured = true): S["TopologyNode"] => node({
  id: "llm-worker", label: "llm-worker (SQS)", detail: `${queues.join(", ")} -> ${RESPONSE.label}`, meta: "region eu-west-1, timeout 120s", configured, icon: "queue",
  children: [...queues.map((label) => ({ id: null, label, detail: "requests out — messages, tools, system prompt" })), RESPONSE],
});
const gitops = (on: boolean): S["TopologyNode"] => node({
  label: "GitOps remediation (SQS)", detail: on ? "shop-gitops-request.fifo" : "not configured", meta: "timeout 120s", configured: on, icon: "queue",
  children: [{ id: null, label: "shop-gitops-request.fifo", detail: "PR requests out — dry_run, open_pr" }, { ...RESPONSE, detail: "responses in — the same queue the LLM path uses" }],
});
const mcp = (meta = "http, auth token set"): S["TopologyNode"] => node({ id: "devops-mcp-server", label: "devops-mcp-server", detail: "http://mcp:3000", meta, icon: "plug" });

const tool = (name: string, write = false, summary: string | null = `Does what ${name} says.`): S["CapabilityTool"] => ({ name, write, summary });
const family = (name: string, reads: string[], writes: string[] = []): S["Capability"] => ({ name, tools: [...reads.map((n) => tool(`${name}_${n}`)), ...writes.map((n) => tool(`${name}_${n}`, true))] });

const FAMILIES: S["Capability"][] = [
  family("k8s", ["list_pods", "get_pod", "pod_logs", "list_events", "list_nodes", "node_pods", "find_unused_resources", "cluster_inventory", "recommend_resources", "describe"], ["restart_deployment", "scale", "set_resources", "set_image", "cordon", "uncordon", "delete_pod", "rollout_undo"]),
  family("loki", ["query", "query_range", "labels"]),
  { name: "agent", tools: [tool("node_host_snapshot"), tool("node_host_history"), tool("vm_restart", true, "Restarts one systemd unit on a host.")] },
  family("prometheus", ["query", "query_range"]),
  family("alertmanager", ["list_alerts"]),
];

const base = { registry_error: null, tools_error: null, capabilities: FAMILIES };

/** The drawn one: a router with a private backend (large work) and a direct one (small work); GitOps is not set up. */
export const topology: S["Topology"] = {
  ...base, inbound: [slack(), alertmanager], outbound: [postgres, redis, worker(["shop-llm-request.fifo"]), gitops(false), mcp()], provider: "router", active_client: null,
  backends: [
    { name: "heavy-a", kind: "private-llm", model: "large-1", endpoint: "via llm-worker (SQS)", route: ["heavy"], via_worker: true },
    { name: "light-a", kind: "claude", model: "small-1", endpoint: "https://api.example.test", route: ["light"], via_worker: false },
  ],
};

/** An agent with one provider and a long tool list: no registry, so the one client stands where the backends would. */
const many = (n: number): S["Capability"][] => [
  family("k8s", Array.from({ length: n - 20 }, (_, i) => `read_${i}`), Array.from({ length: 12 }, (_, i) => `change_${i}`)),
  family("loki", ["query", "query_range", "labels"]), family("prometheus", Array.from({ length: 5 }, (_, i) => `read_${i}`)),
];
export const topologyReal: S["Topology"] = {
  ...base, capabilities: many(70), inbound: [slack(), alertmanager], outbound: [postgres, redis, worker(["shop-llm-request.fifo"], false), gitops(false), mcp()], provider: "claude", backends: [],
  active_client: node({ label: "LLM backend (claude)", detail: "claude-sonnet-4", meta: "api key set" }),
};

/** The tool list could not be read, and nothing is set up but the callers and the MCP address. */
export const topologyNoTools: S["Topology"] = {
  ...topologyReal, capabilities: [], tools_error: "the tool list could not be read: MCP is not connected",
  outbound: [{ ...postgres, configured: false, detail: "not configured" }, { ...redis, configured: false, detail: "in-memory (no Redis)" }, worker(["shop-llm-request.fifo"], false), gitops(false), mcp()],
};

/** Names of 60 characters or more, a private backend with a queue of its own, and a registry that could not be read in full. */
const LONG = "a-backend-named-by-someone-who-likes-long-names-0123456789-abcdef";
export const topologyLong: S["Topology"] = {
  ...base, inbound: [slack("C0A-channel-of-a-very-long-name-0123456789-abcdefghij"), alertmanager],
  outbound: [postgres, redis, worker(["shop-llm-request.fifo", "a-queue-of-its-own-with-a-name-of-sixty-characters-0123456789.fifo"]), gitops(true), mcp()], provider: "router", active_client: null,
  backends: [
    { name: LONG, kind: "private-llm", model: "large-1", endpoint: "via llm-worker (SQS)", route: ["heavy", "light"], via_worker: true },
    { name: "own-queue", kind: "private-llm", model: "a-model-with-a-long-name-0123456789-abcdef", endpoint: "via llm-worker (SQS)", route: [], via_worker: true },
    { name: "light-a", kind: "openai-compatible", model: "small-1", endpoint: "https://api.example.test", route: ["light"], via_worker: false },
  ],
  registry_error: "LLM_ROUTES: backend \"heavy-b\" is not defined",
};
