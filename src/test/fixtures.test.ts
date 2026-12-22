import { expect, it } from "vitest";
import * as f from "./fixtures";

// The fixtures stand in for the API in every page test and screenshot, so what they promise to
// cover is pinned: a page that needs a case should find it here instead of inventing one.
it("the list covers every severity, both states, a NULL namespace and a long CamelCase name", () => {
  const rows = f.incidents.items;
  expect(rows).toHaveLength(10);
  const sev = new Set(rows.map((r) => r.severity));
  for (const s of ["critical", "high", "warning", "medium", "low", "info", null]) expect(sev.has(s)).toBe(true);
  expect(rows.some((r) => r.resolved_at === null)).toBe(true);
  expect(rows.some((r) => r.resolved_at !== null)).toBe(true);
  expect(rows.some((r) => r.namespace === null)).toBe(true);
  expect(rows.some((r) => r.alertname.length > 40 && /[a-z][A-Z]/.test(r.alertname))).toBe(true);
});

it("the overview is 30 days with quiet days and a spike", () => {
  const counts = f.overview.series.map((p) => p.count);
  expect(counts.length).toBeGreaterThanOrEqual(30);
  expect(counts.filter((c) => c === 0).length).toBeGreaterThan(5);
  expect(Math.max(...counts)).toBeGreaterThan(10);
  expect(counts.reduce((a, b) => a + b, 0)).toBe(f.overview.total);
});

it("the full incident has one remediation per verdict state, priced and unpriced usage, and two children", () => {
  const i = f.incident;
  const checks = i.remediations.map((r) => r.check?.status ?? "none").sort();
  expect(checks).toEqual(["awaiting", "done", "none", "none", "pending"]);
  expect(i.remediations.some((r) => r.status === "rejected")).toBe(true);
  expect(i.changes?.changes.length).toBeGreaterThan(0);
  expect(i.changes?.commits.length).toBeGreaterThan(0);
  expect(i.feedback).toHaveLength(1);
  expect(i.children).toHaveLength(2);
  expect(i.usage.some((u) => u.cost_usd !== null)).toBe(true);
  expect(i.usage.some((u) => u.cost_usd === null)).toBe(true);
});

it("the empty incident is a row with nothing the TypeScript agent did not write", () => {
  const e = f.incidentEmpty;
  expect([e.namespace, e.cluster, e.severity, e.slack, e.changes]).toEqual([null, null, null, null, null]);
  expect(e.rca).toBe("");
  expect([e.remediations, e.feedback, e.children, e.usage]).toEqual([[], [], [], []]);
});

it("the harness has a delegate, the postmortems a draft, and there are two or more digests", () => {
  expect(new Set(f.harness.items.map((e) => e.run))).toEqual(new Set(["main", "sub-1"]));
  expect(f.postmortems.items).toHaveLength(3);
  expect(f.postmortem.markdown).toMatch(/^# Postmortem/);
  expect(f.digests.items.length).toBeGreaterThanOrEqual(2);
});
