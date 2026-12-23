import { describe, expect, it } from "vitest";
import type { components } from "../../api/schema";
import { incident, NOW } from "../../test/fixtures";
import { lifecycle } from "./lifecycle";

type D = components["schemas"]["IncidentDetail"];
type R = components["schemas"]["Remediation"];
const now = new Date(NOW);
const MIN = 60_000;
const at = (ms: number) => new Date(now.getTime() - ms).toISOString();
const base: D = { ...incident, created_at: at(40 * MIN), resolved_at: null, remediations: [], feedback: [], usage: [] };
const rem = (o: Partial<R> = {}): R => ({ id: 1, action: "k8s_rollout_restart", params: {}, has_backup: false, status: "succeeded",
  approved_by: null, result: null, created_at: at(10 * MIN), executed_at: at(9 * MIN), check: null, ...o });
const check = (o: Partial<NonNullable<R["check"]>>) => ({ status: "done", verdict: null, detail: null, checked_at: null, due_at: null, ...o });
const step = (d: D, label: string) => lifecycle(d, now).find((s) => s.label === label)!;

describe("lifecycle", () => {
  it("is five steps, fired first, with the exact instant under the age", () => {
    const s = lifecycle(base, now);
    expect(s.map((x) => x.label)).toEqual(["Fired", "Remediation", "Verified", "On-call", "Resolved"]);
    expect(s[0]).toMatchObject({ state: "done", value: "40m ago", sub: "2026-12-22 08:20Z" });
  });
  it("none proposed: the RCA is the whole answer, and nothing is verified", () => {
    expect(step(base, "Remediation")).toMatchObject({ state: "none", value: "None proposed" });
    expect(step(base, "Verified")).toMatchObject({ state: "none", value: "Nothing to verify" });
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
    expect(step(base, "Resolved")).toMatchObject({ state: "warn", value: "Still firing", sub: "open 40m" });
    expect(step({ ...base, resolved_at: at(10 * MIN) }, "Resolved")).toMatchObject({ state: "done", value: "10m ago", sub: "after 30m" });
  });
});
