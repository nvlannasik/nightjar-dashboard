import { describe, expect, it } from "vitest";
import type { components } from "../../api/schema";
import { incident, NOW } from "../../test/fixtures";
import { lifecycle } from "./lifecycle";

type D = components["schemas"]["IncidentDetail"];
type R = components["schemas"]["Remediation"];
const now = new Date(NOW);
const MIN = 60_000;
const at = (ms: number) => new Date(now.getTime() - ms).toISOString();
const base: D = { ...incident, created_at: at(40 * MIN), fired_at: at(65 * MIN), resolved_at: null, remediations: [], feedback: [], usage: [] };
const rem = (o: Partial<R> = {}): R => ({ id: 1, action: "k8s_rollout_restart", params: {}, has_backup: false, status: "succeeded",
  approved_by: null, result: null, created_at: at(10 * MIN), executed_at: at(9 * MIN), check: null, ...o });
const check = (o: Partial<NonNullable<R["check"]>>) => ({ status: "done", verdict: null, detail: null, checked_at: null, due_at: null, ...o });
const step = (d: D, label: string) => lifecycle(d, now).find((s) => s.label === label)!;

describe("lifecycle", () => {
  it("is five steps, fired first, with the exact instant under the age", () => {
    const s = lifecycle(base, now);
    expect(s.map((x) => x.label)).toEqual(["Fired", "Remediation", "Verified", "On-call", "Resolved"]);
    // The alert fired 25 minutes before the agent recorded the incident: the step says when it FIRED.
    expect(s[0]).toMatchObject({ state: "done", value: "1h ago", sub: "2026-12-22 07:55Z" });
  });
  it("none proposed: the RCA is the whole answer, and nothing is verified", () => {
    expect(step(base, "Remediation")).toMatchObject({ state: "none", value: "None proposed" });
    expect(step(base, "Verified")).toMatchObject({ state: "none", value: "Nothing to verify" });
  });
  it("a merged alert says where it was handled, not 'None proposed'", () => {
    expect(step({ ...base, parent_id: 7 }, "Remediation")).toMatchObject({ state: "none", value: "Handled in #7", sub: "merged into that incident" });
    // Its own remediation, if it has one, is still what it is.
    expect(step({ ...base, parent_id: 7, remediations: [rem()] }, "Remediation").value).toBe("k8s_rollout_restart");
  });
  it("proposed and not applied waits, and says so", () => {
    const d = { ...base, remediations: [rem({ status: "proposed", executed_at: null })] };
    expect(step(d, "Remediation")).toMatchObject({ state: "wait", value: "k8s_rollout_restart", sub: "proposed — not applied" });
  });
  it("applied is done, a failed one needs a look", () => {
    expect(step({ ...base, remediations: [rem()] }, "Remediation")).toMatchObject({ state: "done", sub: "succeeded · 9m ago" });
    expect(step({ ...base, remediations: [rem({ status: "failed" })] }, "Remediation").state).toBe("warn");
  });
  it("applied with a check still pending is Checking, not a verdict", () => {
    const d = { ...base, remediations: [rem({ check: check({ status: "pending", due_at: at(-5 * MIN) }) })] };
    expect(step(d, "Verified")).toMatchObject({ state: "wait", value: "Checking" });
  });
  it.each([["recovered", "done"], ["unchanged", "warn"], ["worse", "warn"], ["inconclusive", "warn"], ["something new", "warn"]])(
    "verdict %s is %s: only recovered is good news", (verdict, state) => {
      const d = { ...base, remediations: [rem({ check: check({ verdict, checked_at: at(2 * MIN) }) })] };
      expect(step(d, "Verified")).toMatchObject({ state, value: verdict, sub: "2m ago" });
    });
  it("an abandoned check is no verdict, not Checking", () => {
    const d = { ...base, remediations: [rem({ check: check({ status: "abandoned" }) })] };
    expect(step(d, "Verified")).toMatchObject({ state: "none", value: "No verdict", sub: "no check concluded" });
  });
  it("a reply is done with its outcome, or 'replied' without one", () => {
    const f = { from: null, confirmed_root_cause: null, action_taken: null, outcome: "resolved", created_at: at(5 * MIN) };
    expect(step({ ...base, feedback: [f] }, "On-call")).toMatchObject({ state: "done", value: "resolved", sub: "5m ago" });
    expect(step({ ...base, feedback: [{ ...f, outcome: null }] }, "On-call").value).toBe("replied");
    expect(step(base, "On-call")).toMatchObject({ state: "none", value: "No reply yet" });
  });
  it("still firing warns and says how long it has been open; resolved says how long it took", () => {
    expect(step(base, "Resolved")).toMatchObject({ state: "warn", value: "Still firing", sub: "open 1h 5m" });
    expect(step({ ...base, resolved_at: at(10 * MIN) }, "Resolved")).toMatchObject({ state: "done", value: "10m ago", sub: "after 55m" });
  });
  describe("an incident with no recorded alert start", () => {
    const rec: D = { ...base, fired_at: null };
    it("is Recorded, not Fired, at the time the agent stored it", () => {
      expect(lifecycle(rec, now)[0]).toMatchObject({ label: "Recorded", state: "done", value: "40m ago", sub: "2026-12-22 08:20Z" });
    });
    it("measures from then, and says so", () => {
      expect(step(rec, "Resolved")).toMatchObject({ state: "warn", sub: "open 40m since it was recorded" });
      expect(step({ ...rec, resolved_at: at(10 * MIN) }, "Resolved")).toMatchObject({ value: "10m ago", sub: "30m, recorded to resolved" });
    });
  });
});

// The Verified step reads the same check as the table's verdict cell, of the remediation the
// Remediation step names. Each of these fails one wrong version of that rule.
describe("lifecycle across several remediations", () => {
  const rec = (o: Partial<R>) => rem({ ...o });
  const exec = (id: number, action: string, ageMin: number, o: Partial<R> = {}) =>
    rec({ id, action, created_at: at(ageMin * MIN), executed_at: at((ageMin - 1) * MIN), ...o });
  const of = (...remediations: R[]): D => ({ ...base, remediations });

  it("names the last remediation, not the first", () => {
    const d = of(exec(1, "old_action", 30), exec(2, "new_action", 10));
    expect(step(d, "Remediation").value).toBe("new_action");
  });
  it("an executed action outranks a later proposal that never ran", () => {
    const d = of(exec(1, "applied", 30), rec({ id: 2, action: "later_proposal", status: "proposed", executed_at: null, created_at: at(5 * MIN) }));
    expect(step(d, "Remediation")).toMatchObject({ state: "done", value: "applied" });
  });
  it("Verified reads the last remediation's check: an older recovered does not stand for a newer pending action", () => {
    const d = of(exec(1, "a", 30, { check: check({ verdict: "recovered", checked_at: at(20 * MIN) }) }), exec(2, "b", 10, { check: check({ status: "pending", due_at: at(-3 * MIN) }) }));
    expect(step(d, "Verified")).toMatchObject({ state: "wait", value: "Checking", sub: "next check in 3m" });
  });
  it("a verdict on the last remediation shows although an older check is still pending", () => {
    const d = of(exec(1, "a", 30, { check: check({ status: "pending" }) }), exec(2, "b", 10, { check: check({ verdict: "recovered", checked_at: at(2 * MIN) }) }));
    expect(step(d, "Verified")).toMatchObject({ state: "done", value: "recovered" });
  });
  it("a newer failed or unchecked action leaves an older verdict out of it", () => {
    const d = of(exec(1, "a", 30, { check: check({ verdict: "recovered" }) }), exec(2, "b", 10, { status: "failed" }));
    expect(step(d, "Verified")).toMatchObject({ state: "none", value: "No verdict" });
  });
  it("an expired check is Not applied, as the table says, and an awaiting one waits for the PR", () => {
    expect(step(of(exec(1, "a", 10, { check: check({ status: "expired", detail: "never ran" }) })), "Verified")).toMatchObject({ state: "none", value: "Not applied", sub: "never ran" });
    expect(step(of(exec(1, "a", 10, { check: check({ status: "awaiting" }) })), "Verified")).toMatchObject({ state: "wait", value: "Waiting for the PR" });
  });
  it("an overdue check says so instead of counting backwards", () => {
    expect(step(of(exec(1, "a", 10, { check: check({ status: "pending", due_at: at(2 * MIN) }) })), "Verified")).toMatchObject({ state: "wait", value: "Checking", sub: "check overdue" });
  });
  it("a due time that cannot be read is overdue, never 'next check in —'", () => {
    const d = of(exec(1, "a", 10, { check: check({ status: "pending", due_at: "not a date" }) }));
    expect(step(d, "Verified")).toMatchObject({ state: "wait", value: "Checking", sub: "check overdue" });
  });
  it("a proposal that never ran has nothing to verify", () => {
    expect(step(of(rec({ status: "proposed", executed_at: null })), "Verified")).toMatchObject({ state: "none", value: "Nothing to verify" });
  });
  it("a rejected remediation did not happen, and an executing one is not finished", () => {
    expect(step(of(rec({ status: "rejected", executed_at: null })), "Remediation")).toMatchObject({ state: "none", sub: "rejected — not applied" });
    expect(step(of(exec(1, "a", 10, { status: "executing" })), "Remediation").state).toBe("wait");
  });
  it("shows the latest on-call reply, not the first", () => {
    const f = (outcome: string, ageMin: number) => ({ from: null, confirmed_root_cause: null, action_taken: null, outcome, created_at: at(ageMin * MIN) });
    expect(step({ ...base, feedback: [f("unresolved", 20), f("resolved", 5)] }, "On-call")).toMatchObject({ value: "resolved", sub: "5m ago" });
  });
});
