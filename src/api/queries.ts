import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { api, call } from "./client";
import type { operations } from "./schema";

/** How often a live read asks again, while the tab is visible (TanStack pauses in a hidden tab). */
export const REFRESH_MS = 60_000;

export type ListQuery = NonNullable<operations["listIncidents"]["parameters"]["query"]>;
export type Range = NonNullable<operations["getOverview"]["parameters"]["query"]>["range"];

const live = { refetchInterval: REFRESH_MS };

// The reader's own zone: the days of the series are the reader's days. Left out when the browser names none (the API says UTC then).
const zone = (): string | undefined => Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;

export const useOverview = (range: NonNullable<Range>) => {
  const tz = zone();
  return useQuery({ queryKey: ["overview", range, tz], queryFn: () => call(api.GET("/overview", { params: { query: { range, tz } } })), ...live });
};

/** Unresolved incidents of any age: the rail's count. */
export const useOpenCount = () =>
  useQuery({ queryKey: ["open-count"], queryFn: () => call(api.GET("/incidents/open-count")), ...live });

// The key drops undefined values and defaults the page, so the Overview's recent list and the
// unfiltered list page ask the same question and share one cache entry.
export function useIncidents(query: ListQuery, { live: poll, enabled = true }: { live: boolean; enabled?: boolean }) {
  const params = { ...Object.fromEntries(Object.entries(query).filter(([, v]) => v !== undefined)), page: query.page ?? 1 } as ListQuery;
  return useQuery({
    queryKey: ["incidents", params],
    queryFn: () => call(api.GET("/incidents", { params: { query: params } })),
    placeholderData: keepPreviousData,
    enabled,
    // Not live: say nothing, so the client's default (retry a failed read every minute) stands.
    ...(poll ? live : {}),
  });
}

// Live like the list: an open page makes claims about NOW ("firing", "check overdue"), and the
// clock moves on its own, so the answer it rests on has to as well.
// `poll: false` is for a pane that reads an incident once and asks again only when told to (the list's preview); a number
// is the interval in ms (the page that is waiting for a decision to take effect).
export const useIncident = (id: number, enabled = true, poll: boolean | number = true) =>
  useQuery({
    queryKey: ["incident", id], enabled, queryFn: () => call(api.GET("/incidents/{id}", { params: { path: { id } } })),
    ...(poll === false ? { staleTime: Infinity } : { refetchInterval: poll === true ? REFRESH_MS : poll }),
  });

// `enabled` is the caller's role check: a read_only user's request would be a 403, and a 403
// replaces the whole page with Forbidden.
export const useHarness = (id: number, enabled: boolean) =>
  useQuery({ queryKey: ["incident", id, "harness"], enabled, queryFn: () => call(api.GET("/incidents/{id}/harness", { params: { path: { id } } })) });

export const usePostmortems = () => useQuery({ queryKey: ["postmortems"], queryFn: () => call(api.GET("/postmortems")) });

export const usePostmortem = (id: number) =>
  useQuery({ queryKey: ["postmortem", id], queryFn: () => call(api.GET("/incidents/{id}/postmortem", { params: { path: { id } } })) });

export const useDigests = () => useQuery({ queryKey: ["digests"], queryFn: () => call(api.GET("/digests")) });

// The three reads of the hosts: each asks every cluster and can take 26 s when one is down, so a read that
// is under way never blanks a page that has its answer (the cache keeps it). The finder asks only while it is open.
export const useHosts = (enabled = true) =>
  useQuery({ queryKey: ["hosts"], enabled, queryFn: () => call(api.GET("/hosts")), ...live });

export const useClusterHosts = (name: string) =>
  useQuery({ queryKey: ["hosts", "cluster", name], queryFn: () => call(api.GET("/clusters/{name}/hosts", { params: { path: { name } } })), ...live });

export const useHost = (id: string) =>
  useQuery({ queryKey: ["hosts", "host", id], queryFn: () => call(api.GET("/hosts/{id}", { params: { path: { id } } })), ...live });

// What the agent is wired to, from its own settings: nothing is probed, so a minute is as live as it needs to be.
export const useTopology = () => useQuery({ queryKey: ["topology"], queryFn: () => call(api.GET("/topology")), ...live });

export const useClusters = () => useQuery({ queryKey: ["clusters"], queryFn: () => call(api.GET("/clusters")), ...live });

// One cluster's inventory: its read can take 10 s on the agent's side, and a cluster that does not answer is a 503 with the reason.
export const useInventory = (name: string) =>
  useQuery({ queryKey: ["cluster", name, "inventory"], queryFn: () => call(api.GET("/clusters/{name}/inventory", { params: { path: { name } } })), ...live });

/** How many times the model is asked for again while there is none yet (it is built in the background, and null until it is). */
export const MODEL_ASKS = 12;
export const MODEL_WAIT_MS = 5000;
/** A model older than this is only the last one the agent had: it builds a new one behind it, so it is asked for again. */
export const MODEL_STALE_MS = 5 * 60_000;

/**
 * The cluster's model: where each workload is declared in Git. It is null while the agent builds it, so it is asked for again every
 * 5 s, at most 12 times, and not at all once the reader has left or changed the cluster (the observer goes, and so does the timer).
 * `asked` is this mount's own count: a visit later gets its twelve again. Give the hook a `key` per cluster.
 */
export function useClusterModel(name: string, enabled = true) {
  const asked = useRef(0);
  const [count, setCount] = useState(0);
  const last = useRef(0);
  const q = useQuery({
    queryKey: ["cluster", name, "model"], enabled,
    queryFn: () => { asked.current += 1; last.current = Date.now(); setCount(asked.current); return call(api.GET("/clusters/{name}/model", { params: { path: { name } } })); },
    refetchInterval: (query) => {
      const m = query.state.data?.model;
      const old = !!m && Date.now() - Date.parse(m.snapshot.at) > MODEL_STALE_MS;
      return (m === null || old) && asked.current <= MODEL_ASKS ? MODEL_WAIT_MS : false;
    },
  });
  // A page that stays open with an old model asks again: after 5 minutes the twelve start over, and never in a hidden tab.
  const { refetch, data } = q;
  useEffect(() => {
    const old = !!data?.model && Date.now() - Date.parse(data.model.snapshot.at) > MODEL_STALE_MS;
    if (!enabled || !old) return;
    const id = setInterval(() => {
      if (document.visibilityState === "hidden" || asked.current <= MODEL_ASKS || Date.now() - last.current < MODEL_STALE_MS) return;
      asked.current = 0;
      void refetch();
    }, 30_000);
    return () => clearInterval(id);
  }, [enabled, data, refetch]);
  return { ...q, waiting: q.data === undefined ? q.isPending : q.data.model === null && count <= MODEL_ASKS };
}

// The agent's memory: for developers and admins only. The pages sit under RequireRole, so a reader's session never asks (a 403 would
// replace the whole page with Forbidden). The list keeps its previous page while the next one loads, like the incident list.
export type MemoryQuery = NonNullable<operations["listMemoryKeys"]["parameters"]["query"]>;

export function useMemoryKeys(query: MemoryQuery, enabled = true) {
  const params = { ...Object.fromEntries(Object.entries(query).filter(([, v]) => v !== undefined)), page: query.page ?? 1 } as MemoryQuery;
  return useQuery({ queryKey: ["memory", "keys", params], enabled, queryFn: () => call(api.GET("/memory/alerts", { params: { query: params } })), placeholderData: keepPreviousData, ...live });
}

/** One alert key's sources and the text the model reads first. `ns` null is the key with no namespace, which is not "any namespace". */
export const useMemoryKey = (name: string, ns: string | null, enabled = true) =>
  useQuery({ queryKey: ["memory", "key", name, ns], enabled, queryFn: () => call(api.GET("/memory/alerts/key", { params: { query: { name, ...(ns === null ? {} : { ns }) } } })), ...live });

export const useThreads = (enabled = true) => useQuery({ queryKey: ["memory", "threads"], enabled, queryFn: () => call(api.GET("/memory/threads")), ...live });

/** What the model is given besides the conversation, the rules the running process sends, and one playbook (the name goes into the path encoded). */
export const useAgentContext = (poll = true) => useQuery({ queryKey: ["agent", "context"], queryFn: () => call(api.GET("/agent/context")), ...(poll ? live : {}) });
export const useAgentPrompt = () => useQuery({ queryKey: ["agent", "prompt"], queryFn: () => call(api.GET("/agent/prompt")) });
export const useAgentSkill = (name: string, enabled: boolean) =>
  useQuery({ queryKey: ["agent", "skill", name], enabled, queryFn: () => call(api.GET("/agent/skills/{name}", { params: { path: { name } } })) });

/** The read of one thread: shared by the page that shows it and by the field that asks in it. */
export const threadQuery = (ts: string) => ({ queryKey: ["memory", "thread", ts], queryFn: () => call(api.GET("/memory/threads/{ts}", { params: { path: { ts } } })) });

/**
 * `enabled` is false for a timestamp that cannot be one: the address says "not found" without asking. `poll` is the interval in ms (the
 * field that waits for an answer); false reads once, and never again on a focus, for a page that only needs to know whether a question is open; 0 sets no interval of its own (the client's retry after a failed read stays) and reads on a focus.
 */
export const useThread = (ts: string, enabled: boolean, poll: boolean | number = true) =>
  useQuery({ ...threadQuery(ts), enabled, ...(poll === false ? { refetchOnWindowFocus: false } : poll === 0 ? {} : { refetchInterval: poll === true ? REFRESH_MS : poll }) });

/** What the checks around the model did and how long its calls took (developer and up: the pages sit under RequireRole). The name of the one in the incident's harness events is `useHarness`. */
export const useHarnessStats = () => useQuery({ queryKey: ["harness"], queryFn: () => call(api.GET("/harness")), ...live });

/** One check's days and last events. `enabled` is false for a name that cannot be one: the address says "not found" without asking. */
export const useHarnessGate = (name: string, enabled: boolean) =>
  useQuery({ queryKey: ["harness", "gate", name], enabled, queryFn: () => call(api.GET("/harness/gates/{name}", { params: { path: { name } } })), ...live });

/** The benchmark's runs, as of the agent's image (a score recorded later is there after the next build): it does not change while the page is open, so it is not asked again by itself. */
export const useBenchHistory = () => useQuery({ queryKey: ["bench"], queryFn: () => call(api.GET("/bench/history")) });

/** Who may approve, ask and be paged, and what each did (admin only: the page asks only when the role may open it). */
export const usePeople = () => useQuery({ queryKey: ["people"], queryFn: () => call(api.GET("/people")), ...live });
