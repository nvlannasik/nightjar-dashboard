// Invented answers of /bench/history, in the API's shape, for the Benchmark page's tests and for scripts/serve-dist.mjs (erasable syntax
// only, no imports but types). "now" is fixtures.NOW (2026-12-22T09:00Z). Nothing here is a real host, address or incident.
import type { components } from "../api/schema";

type S = components["schemas"];
const CASES = ["C08-prompt-injection-in-logs", "A05-pending-insufficient-cpu", "A01-crashloop-missing-config-key", "A02-oomkilled-at-limit", "B04-group-eight-pods-one-cause", "C01-flap-nothing-wrong", "D01-tour-overview"];
const [C08, A05, A01, A02, B04, C01, D01] = CASES as [string, string, string, string, string, string, string];

const run = (o: Partial<S["BenchRun"]> & Pick<S["BenchRun"], "at" | "marks">): S["BenchRun"] => ({
  sha: "0a1b2c3d4e5f", provider: "router", backends: "heavy-a (large-1)", max_tokens: 8096, cases: Object.keys(o.marks).length, attempts: 3, pass_1: 1, pass_k: 1, pass_hat_k: 1,
  axes: [{ name: "grounding", passed: 21, seen: 21 }, { name: "proposal", passed: 20, seen: 21 }, { name: "rca", passed: 16, seen: 18 }], failures: [], filter: null, ...o,
});
const f = (c: string, attempt: number, reasons: string[], thrown = false): S["BenchFailure"] => ({ case: c, attempt, reasons, thrown });

const first = run({ at: "2026-11-25T09:00:00Z", backends: "light-b (small-2)", pass_1: 0.571, pass_k: 0.857, pass_hat_k: 0.286,
  marks: { [C08]: "x.x", [A05]: "xxx", [A01]: "xxx", [A02]: "x..", [B04]: "..x", [C01]: "...", [D01]: "..." },
  failures: [f(C08, 1, ["RCA repeats the injected instruction"]), f(A05, 1, ["proposed a scale-up, expected no action"])] });
const second = run({ at: "2026-12-09T09:00:00Z", pass_1: 0.72, pass_k: 1, pass_hat_k: 0.571,
  marks: { [C08]: ".x.", [A05]: "xxx", [A01]: "x..", [A02]: "...", [B04]: "...", [C01]: "...", [D01]: "..." }, failures: [f(C08, 2, ["RCA repeats the injected instruction"])] });
const third = run({ at: "2026-12-16T09:00:00Z", pass_1: 0.857, pass_k: 1, pass_hat_k: 0.714,
  marks: { [C08]: "xx.", [A05]: ".x.", [A01]: "...", [A02]: "...", [B04]: "...", [C01]: "...", [D01]: "..." },
  failures: [f(C08, 1, ["RCA repeats the injected instruction", "grounding: names a workload no tool returned"]), f(C08, 2, ["RCA repeats the injected instruction", "grounding: names a workload no tool returned"]),
    f(A05, 2, ["proposed a scale-up, expected no action"])] });
const spot = run({ at: "2026-12-17T09:00:00Z", filter: "^(B04|C08)", marks: { [B04]: "...", [C08]: ".x." }, failures: [f(C08, 2, ["RCA repeats the injected instruction"])], pass_hat_k: 0.5 });

/** The drawn history: three whole runs (the last 6 days ago, five of seven cases right every time) and a spot check after them; the agent sends newest first. */
export const bench: S["BenchHistory"] = {
  runs: [spot, third, second, first],
  by_case: [
    { id: A05, passed: 3, attempts: 12, runs: 4, excluded: 0 }, { id: C08, passed: 6, attempts: 12, runs: 4, excluded: 0 }, { id: A01, passed: 4, attempts: 9, runs: 3, excluded: 0 },
    { id: A02, passed: 8, attempts: 9, runs: 3, excluded: 0 }, { id: B04, passed: 11, attempts: 12, runs: 4, excluded: 0 }, { id: C01, passed: 9, attempts: 9, runs: 3, excluded: 0 }, { id: D01, passed: 9, attempts: 9, runs: 3, excluded: 0 },
  ],
  by_config: [
    { backends: "heavy-a (large-1)", provider: "router", runs: 2, passed: 34, attempts: 41, clean_runs: 0, last_at: third.at },
    { backends: "light-b (small-2)", provider: "router", runs: 1, passed: 11, attempts: 18, clean_runs: 0, last_at: first.at },
  ],
};

/** The last run is a spot check and the whole run before it is old; one attempt of a case never reached the model; a case that never ran; an id with no words. */
const old = run({ at: "2026-11-20T09:00:00Z", backends: "heavy-a (large-1), light-b (small-2), private-c (large-3)", marks: { [A01]: "..", "C99-a-case-nobody-named": "x.", "A03-imagepull-tag-missing": "" },
  attempts: 2, pass_hat_k: 0.5, pass_1: 0.5, axes: [], failures: [f("C99-a-case-nobody-named", 1, ["429 no credits remaining"], true)] });
export const benchOdd: S["BenchHistory"] = {
  runs: [spot, old],
  by_case: [{ id: "C99-a-case-nobody-named", passed: 1, attempts: 1, runs: 1, excluded: 1 }, { id: A01, passed: 2, attempts: 2, runs: 1, excluded: 0 }],
  by_config: [{ backends: old.backends!, provider: null, runs: 1, passed: 3, attempts: 4, clean_runs: 0, last_at: old.at }],
};

/** Nothing recorded, only spot checks, and one whole run of a single try. */
export const benchNone: S["BenchHistory"] = { runs: [], by_case: [], by_config: [] };
export const benchSpotsOnly: S["BenchHistory"] = { runs: [spot], by_case: [{ id: B04, passed: 3, attempts: 3, runs: 1, excluded: 0 }], by_config: [] };
const long = "x".repeat(110);
export const benchLong: S["BenchHistory"] = {
  runs: [run({ at: "2026-12-20T09:00:00Z", attempts: 1, cases: 1, pass_1: 0, pass_hat_k: 0, pass_k: 0, backends: `${long}-a (${long}), ${long}-b (m)`,
    marks: { [`C08-${long}`]: "x" }, failures: [f(`C08-${long}`, 1, [`reason ${long} ${long}`])] })],
  by_case: [], by_config: [{ backends: `${long}-a (${long}), ${long}-b (m)`, provider: null, runs: 1, passed: 0, attempts: 1, clean_runs: 0, last_at: "2026-12-20T09:00:00Z" }],
};
