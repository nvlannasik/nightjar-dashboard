import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { components } from "../../api/schema";
import { incident, NOW } from "../../test/fixtures";
import { TIME } from "../../test/unfinished";
import { checkView, clockOf, startOf, wayOf } from "./way";

type D = components["schemas"]["IncidentDetail"];
type R = components["schemas"]["Remediation"];
const now = new Date(NOW);
const MIN = 60_000;
const at = (ms: number) => new Date(now.getTime() - ms).toISOString();
// The reader's zone is UTC here: 07:55Z is "07:55".
const TZ = process.env.TZ;
beforeAll(() => { process.env.TZ = "UTC"; });
afterAll(() => { if (TZ === undefined) delete process.env.TZ; else process.env.TZ = TZ; });

const base: D = { ...incident, created_at: at(40 * MIN), fired_at: at(65 * MIN), resolved_at: null, confidence: "high", progress: { stage: "cleared", until: null }, remediations: [], feedback: [], usage: [], parent_id: null };
const rem = (o: Partial<R> = {}): R => ({ id: 1, action: "k8s_rollout_restart", params: {}, has_backup: false, status: "succeeded",
  approved_by: null, result: null, created_at: at(10 * MIN), executed_at: at(9 * MIN), check: null, ...o });
const check = (o: Partial<NonNullable<R["check"]>>) => ({ status: "done", verdict: null, detail: null, checked_at: null, due_at: null, ...o });
const way = (d: D) => wayOf(d, now).map((s) => `${s.step}|${s.title}|${s.note}`);
const of = (remediations: R[], o: Partial<D> = {}): D => ({ ...base, remediations, ...o });

describe("wayOf", () => {
  it("fired, the cause with its confidence, no fix, and not resolved yet", () => {
    expect(way(base)).toEqual(["done|Fired|07:55", "done|Cause found|08:20, high confidence", "none|No fix proposed|", "todo|Resolved|"]);
  });
  it("an incident with no recorded alert start is Recorded, at the time the agent stored it", () => {
    expect(way({ ...base, fired_at: null })[0]).toBe("done|Recorded|08:20");
  });
  it("without an analysis there is no answer, and a confidence that is not rated adds nothing", () => {
    expect(way({ ...base, rca: "" })[1]).toBe("none|No answer|");
    expect(way({ ...base, confidence: null })[1]).toBe("done|Cause found|08:20");
  });
  it.each([[null], ["unknown"], ["Unknown"]])("a confidence of %s is not rated: no word about it", (c) => {
    expect(way({ ...base, confidence: c })[1]).toBe("done|Cause found|08:20");
  });
  it("an investigation that did not finish found no cause, and says so", () => {
    expect(way({ ...base, rca: TIME })[1]).toBe("none|No cause found|08:20, the investigation did not finish");
    expect(way({ ...base, rca: TIME, confidence: "unknown" })[1]).toBe("none|No cause found|08:20, the investigation did not finish");
  });
  it("an analysis with no cause section is posted, not a cause found", () => {
    expect(way({ ...base, rca: "The pods restart after the rollout." })[1]).toBe("done|Analysis posted|08:20, high confidence");
  });
  it("resolved says when and after how long, from the start it has", () => {
    expect(way({ ...base, resolved_at: at(10 * MIN) }).at(-1)).toBe("done|Resolved|08:50, after 55m");
    expect(way({ ...base, fired_at: null, resolved_at: at(10 * MIN) }).at(-1)).toBe("done|Resolved|08:50, after 30m");
  });
  it("a moment on another day carries its day", () => {
    expect(way({ ...base, resolved_at: new Date(now.getTime() + 20 * 3600_000).toISOString() }).at(-1)).toBe("done|Resolved|Dec 23, 05:00, after 21h 5m");
    expect(clockOf("not a date", base.created_at)).toBe("");
  });
  it("a merged alert is fired, merged into the other one, resolved", () => {
    expect(way({ ...base, rca: "", parent_id: 7, resolved_at: at(MIN) })).toEqual(["done|Fired|07:55", "done|Merged into #7|", "done|Resolved|08:59, after 1h 4m"]);
    // the agent stores a line of its own as the analysis of a merged alert: the parent alone decides, whatever else is stored
    expect(way({ ...base, parent_id: 7, rca: "Merged into the incident in this thread (same node)." }).map((w) => w.split("|")[1])).toEqual(["Fired", "Merged into #7", "Resolved"]);
  });

  describe("one fix", () => {
    const waiting = (o: Partial<R> = {}, until = at(-20 * MIN)): D => of([rem({ status: "proposed", executed_at: null, ...o })], { progress: { stage: "needs_you", until } });
    it("proposed inside its window waits for you, and a check is still to come", () => {
      expect(way(waiting())).toEqual(["done|Fired|07:55", "done|Cause found|08:20, high confidence", "needs|The fix waits for you|since 08:50", "todo|Checked|", "todo|Resolved|"]);
    });
    it("proposed and past its window expired: nobody approved it in time", () => {
      expect(way(waiting({}, at(MIN)))[2]).toBe("working|The approval window has passed|Reading the incident again.");
      expect(way(of([rem({ status: "proposed", executed_at: null })]))[2]).toBe("none|The fix expired|nobody approved it in time");
    });
    it("rejected says by whom, and the dashboard is named as such", () => {
      expect(way(of([rem({ status: "rejected", executed_at: null, approved_by: { id: "U1", name: "Alice" } })]))[2]).toBe("none|The fix was rejected|by Alice");
      expect(way(of([rem({ status: "rejected", executed_at: null, approved_by: { id: "dashboard:alice", name: null } })]))[2]).toBe("none|The fix was rejected|by alice, on the dashboard");
    });
    it("a proposal the agent closed because nobody answered (rejected, with nobody's name) expired: nobody rejected it", () => {
      expect(way(of([rem({ status: "rejected", executed_at: null, approved_by: null, result: "expired (approval window passed)" })]))[2]).toBe("none|The fix expired|nobody approved it in time");
    });
    it("an alert that cleared inside the window says that the fix was not needed, not that nobody approved it", () => {
      const r = rem({ status: "rejected", executed_at: null, approved_by: null, created_at: at(30 * MIN) });
      expect(way(of([r], { resolved_at: at(20 * MIN) }))[2]).toBe("none|The fix was not needed any more|the incident was resolved first");
      expect(way(of([r], { resolved_at: at(5 * MIN) }))[2]).toBe("none|The fix expired|nobody approved it in time");
    });
    it("a pull request that was never merged is not applied; one with no check yet is opened", () => {
      const pr = { gitops: true, helmRelease: { name: "shop", namespace: "shop" } };
      expect(way(of([rem({ params: pr, check: check({ status: "expired", detail: "closed without merging" }) })]))[2]).toBe("none|The change was never applied|closed without merging");
      expect(way(of([rem({ params: pr })]))[2]).toBe("done|Pull request opened|08:51");
      expect(way(of([rem()]))[2]).toBe("done|The fix was applied|not checked");
    });
    it("approved or executing is being applied, and a check is still to come", () => {
      for (const status of ["approved", "executing"]) {
        expect(way(of([rem({ status, executed_at: null })])).slice(2)).toEqual(["working|Applying the fix|", "todo|Checked|", "todo|Resolved|"]);
      }
    });
    it("failed", () => {
      expect(way(of([rem({ status: "failed" })]))[2]).toBe("failed|The fix failed|08:51");
    });
    it("succeeded with a check not concluded is being checked: the time left, or overdue", () => {
      expect(way(of([rem({ check: check({ status: "pending", due_at: at(-3 * MIN) }) })]))[2]).toBe("working|Checking the fix|3 min left");
      expect(way(of([rem({ check: check({ status: "pending", due_at: at(-20_000) }) })]))[2]).toBe("working|Checking the fix|under a minute left");
      expect(way(of([rem({ check: check({ status: "pending", due_at: at(2 * MIN) }) })]))[2]).toBe("working|Checking the fix|overdue");
      expect(way(of([rem({ check: check({ status: "pending", due_at: "not a date" }) })]))[2]).toBe("working|Checking the fix|overdue");
    });
    it("a check that waits for a pull request is a pull request to merge", () => {
      expect(way(of([rem({ check: check({ status: "awaiting" }) })]))[2]).toBe("working|Pull request to merge|");
    });
    it.each([["recovered", "held|The fix held"], ["unchanged", "failed|The fix did not hold"], ["worse", "failed|The fix made it worse"]])("a %s check", (verdict, words) => {
      expect(way(of([rem({ check: check({ verdict, checked_at: at(2 * MIN) }) })]))[2]).toBe(`${words}|08:58`);
    });
    it.each(["inconclusive", "something new"])("a verdict that is not one of the three (%s) is applied, with no verdict: it is not good news", (verdict) => {
      expect(way(of([rem({ check: check({ verdict }) })]))[2]).toBe("done|The fix was applied|no verdict");
    });
    it.each([["abandoned"], ["done"]])("a check that ended (%s) without a verdict, or none at all, is applied, with no verdict", (status) => {
      expect(way(of([rem({ check: check({ status }) })]))[2]).toBe("done|The fix was applied|no verdict");
      expect(way(of([rem()]))[2]).toBe("done|The fix was applied|not checked");
    });
  });

  describe("several fixes", () => {
    const f = (id: number, ageMin: number, o: Partial<R> = {}) => rem({ id, created_at: at(ageMin * MIN), executed_at: at((ageMin - 1) * MIN), ...o });
    it("one step each, oldest first, named by number", () => {
      const d = of([f(2, 10, { check: check({ verdict: "recovered", checked_at: at(MIN) }) }), f(1, 30, { check: check({ verdict: "unchanged", checked_at: at(20 * MIN) }) })]);
      expect(way(d).slice(2, 4)).toEqual(["failed|Fix 1 did not hold|08:40", "held|Fix 2 held|08:59"]);
    });
    it("the last one decides what is still to come, and an older proposal that never ran expired", () => {
      const d = of([f(1, 30, { status: "proposed", executed_at: null }), f(2, 10, { status: "executing", executed_at: null })]);
      expect(way(d).slice(2)).toEqual(["none|Fix 1 expired|nobody approved it in time", "working|Applying fix 2|", "todo|Checked|", "todo|Resolved|"]);
    });
    it("at most six steps: the oldest fixes become one, failed when one of them failed", () => {
      const fixes = [1, 2, 3, 4, 5].map((i) => f(i, 60 - i * 5, i === 2 ? { status: "failed" } : { check: check({ verdict: "recovered", checked_at: at(MIN) }) }));
      const s = way(of(fixes));
      expect(s).toHaveLength(6);
      expect(s.slice(2, 5)).toEqual(["failed|3 earlier fixes|", expect.stringMatching(/^held\|Fix 4 held/), expect.stringMatching(/^held\|Fix 5 held/)]);
    });
    it("folded fixes that all went well are not marked", () => {
      const fixes = [1, 2, 3, 4].map((i) => f(i, 60 - i * 5, { check: check({ verdict: "recovered", checked_at: at(MIN) }) }));
      expect(way(of(fixes)).slice(2, 3)).toEqual(["none|2 earlier fixes|"]);
      expect(way(of(fixes, { resolved_at: at(MIN) }))).toHaveLength(6);
    });
    it("six steps stay six", () => {
      expect(way(of([1, 2, 3].map((i) => f(i, 60 - i * 5))))).toHaveLength(6);
    });
  });
});

describe("startOf", () => {
  it("is the alert's start, and says when it is only the time it was recorded", () => {
    expect(startOf({ fired_at: "2026-12-22T07:55:00Z", created_at: "2026-12-22T08:20:00Z" })).toEqual({ at: "2026-12-22T07:55:00Z", fired: true });
    expect(startOf({ fired_at: null, created_at: "2026-12-22T08:20:00Z" })).toEqual({ at: "2026-12-22T08:20:00Z", fired: false });
  });
});

describe("checkView", () => {
  const view = (c: R["check"]) => checkView(rem({ check: c }), now);
  it("none, a verdict, awaiting, expired, no verdict, checking", () => {
    expect(view(null)).toEqual({ kind: "none" });
    expect(view(check({ verdict: "worse", detail: "d", checked_at: "x" }))).toEqual({ kind: "verdict", verdict: "worse", detail: "d", checkedAt: "x" });
    expect(view(check({ status: "awaiting" }))).toEqual({ kind: "awaiting" });
    expect(view(check({ status: "expired", detail: "never ran" }))).toEqual({ kind: "expired", detail: "never ran" });
    expect(view(check({ status: "abandoned" }))).toEqual({ kind: "noverdict", detail: null });
    expect(view(check({ status: "pending", due_at: at(-4 * MIN) }))).toEqual({ kind: "checking", overdue: false, waitMs: 4 * MIN });
  });
  it("a check past its time, or whose time cannot be read, is overdue, never a wait counted backwards", () => {
    expect(view(check({ status: "pending", due_at: at(MIN) }))).toMatchObject({ kind: "checking", overdue: true });
    expect(view(check({ status: "pending", due_at: "not a date" }))).toMatchObject({ kind: "checking", overdue: true });
    expect(view(check({ status: "pending", due_at: null }))).toEqual({ kind: "checking", overdue: false, waitMs: null });
  });
});

it("a stored reason of a run of separators is not quadratic to read", async () => {
  const { whyUnknown } = await import("./way");
  const r = { result: `outcome unknown — ${"a. ".repeat(50_000)}` } as never;
  const t = performance.now();
  expect(whyUnknown(r).endsWith("a.")).toBe(true);
  expect(performance.now() - t).toBeLessThan(500);
});
