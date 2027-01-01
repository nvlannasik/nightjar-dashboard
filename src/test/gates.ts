// Invented answers of /harness and /harness/gates/{name}, in the API's shape, for the Harness pages' tests and for scripts/serve-dist.mjs
// (erasable syntax only, no imports but types). Nothing here is a real host, address or incident. The outcomes are the ones the agent records.
import type { components } from "../api/schema";

type S = components["schemas"];

/** The agent's closed list of checks (trace/names.go): the page's words must cover every one. */
export const GATE_NAMES = [
  "no-evidence", "log-gap", "image-gap", "rca-completeness", "nudge-lost-rca", "scope-decline", "tool-budget", "iteration-ceiling", "deadline", "delegate",
  "placeholder", "injection", "repeat-call", "log-fanout", "scope-lock", "write-blocked", "confidence-cap", "cluster-cap", "template-echo", "fabricated-note",
  "runbook", "offer", "grounding", "rca-structure", "rca-preface", "unsafe-advice", "remediation-replacement", "remediation-quarantine", "remediation-orphan", "remediation-offer",
  "remediation-target", "remediation-resource-fault", "remediation-scale", "remediation-image", "remediation-kind", "remediation-rollback", "remediation-node",
  "remediation-other", "dry-run", "proposal",
];

const g = (name: string, outcome: string, d7: number, d30: number): S["GateRow"] => ({ name, outcome, d7, d30 });

/** The drawn week: 31 investigations, repeated calls answered from memory and capped answers on top. */
export const harness: S["Harness"] = {
  runs_7d: 31, runs_30d: 118,
  gates: [
    g("repeat-call", "memo", 41, 173), g("confidence-cap", "capped", 9, 38), g("confidence-cap", "kept-high", 12, 44),
    g("log-gap", "nudge", 7, 31), g("log-gap", "accepted", 5, 21), g("log-gap", "restored", 1, 6), g("log-gap", "kept-earlier", 1, 4),
    g("proposal", "posted", 3, 14), g("proposal", "null", 6, 27), g("proposal", "refused-hidden", 2, 8),
    g("rca-completeness", "nudge", 4, 19), g("rca-completeness", "accepted", 4, 17), g("rca-completeness", "kept-earlier", 0, 2),
    g("iteration-ceiling", "forced", 5, 16), g("grounding", "nudge", 2, 9), g("grounding", "gap", 1, 4), g("runbook", "dropped", 2, 8),
    g("deadline", "forced", 1, 3), g("deadline", "apology", 0, 1), g("rca-structure", "card", 25, 90), g("rca-structure", "conversation", 6, 28),
  ],
  llm: [
    { backend: "heavy-a", calls: 41, p50_ms: 3900, p95_ms: 9000 },
    { backend: "heavy-b", calls: 96, p50_ms: 7100, p95_ms: 19_800 },
    { backend: "private-b", calls: 214, p50_ms: 21_400, p95_ms: 88_200 },
  ],
};

/** A week with nothing recorded but investigations, and a week with none. */
export const harnessQuiet: S["Harness"] = { runs_7d: 31, runs_30d: 118, gates: [g("deadline", "forced", 0, 3), g("repeat-call", "memo", 0, 9)], llm: [] };
export const harnessNone: S["Harness"] = { runs_7d: 0, runs_30d: 0, gates: [], llm: [] };
/** 39 checks and a check this page does not know, an outcome it does not know, and 120-character names. */
const long = "x".repeat(110);
export const harnessOdd: S["Harness"] = {
  runs_7d: 4, runs_30d: 9, llm: [{ backend: `backend-${long}`, calls: 1, p50_ms: 800, p95_ms: 800 }],
  gates: [g("repeat-call", "memo", 2, 3), g("repeat-call", `odd-${long}`, 1, 1), g(`new-${long}`, "vetoed", 3, 5), g("new-check", "nudge", 1, 2)],
};

const day = (i: number): string => new Date(Date.UTC(2026, 10, 23 + i)).toISOString().slice(0, 10);
const COUNTS = [0, 1, 0, 0, 2, 1, 0, 3, 0, 0, 1, 0, 0, 0, 4, 1, 0, 0, 0, 2, 0, 0, 1, 0, 0, 0, 0, 1, 0, 2];
export const gateDaily: S["GateDay"][] = COUNTS.map((count, i) => ({ day: day(i), count }));
const ev = (thread_ts: string, outcome: string, detail: string, minutes: number, incident_id: number | null): S["GateEvent"] =>
  ({ thread_ts, outcome, detail, created_at: new Date(Date.parse("2026-12-22T09:00:00Z") - minutes * 60_000).toISOString().replace(".000Z", "Z"), incident_id });

/** The step limit: five last events, one without an incident, one from a delegate's thread, one with no detail. */
export const harnessGate: S["HarnessGate"] = {
  name: "iteration-ceiling", daily: gateDaily,
  events: [
    ev("1797920640.104529", "forced", "", 120, 431), ev("1797920000.000100", "forced", "", 300, null),
    ev("1797919000.000200/sub-1", "exhausted", "", 430, 430), ev("1797918000.000300", "forced", "", 1500, 428), ev("1797917000.000400", "forced", "", 4300, 429),
  ],
};
/** A gate with a nudge and its fates (its days count both), details, and an event of an outcome the page does not know. */
export const harnessGateNudge: S["HarnessGate"] = {
  name: "log-gap", daily: gateDaily,
  events: [ev("1797920640.104529", "nudge", "after 3 tool round(s)", 60, 431), ev("1797920640.104529", "accepted", "", 59, 431), ev("1797920000.000100", "oddity", `d-${long}`, 900, null)],
};
export const harnessGateNone: S["HarnessGate"] = { name: "deadline", daily: gateDaily.map((d) => ({ ...d, count: 0 })), events: [] };
