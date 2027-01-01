import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseFilters } from "./filters";
import { chipsOf, suggest, take } from "./suggest";

const TZ = process.env.TZ;
beforeAll(() => { process.env.TZ = "Asia/Jakarta"; });
afterAll(() => { if (TZ === undefined) delete process.env.TZ; else process.env.TZ = TZ; });

const NOW = new Date("2026-12-22T09:00:00Z"); // Tuesday 16:00 in Jakarta
const labels = (text: string, clusters: string[] = []) => suggest(text, NOW, clusters).map((s) => s.label);
const f = (qs: string) => parseFilters(new URLSearchParams(qs));

describe("suggest", () => {
  it("offers a start when nothing is typed", () => {
    expect(labels("")).toEqual(["Severity is critical", "Today", "Last 7 days", "A fix that made it worse"]);
    expect(labels("   ")).toEqual(labels(""));
  });
  it("a severity from its first two letters, then the free forms", () => {
    expect(labels("cr")).toEqual(["Severity is critical", "Contains “cr”", "Namespace is cr", "Alert is cr"]);
    expect(suggest("cr", NOW, [])[0]!.patch).toEqual({ severity: "critical" });
    for (const [t, s] of [["hi", "high"], ["wa", "warning"], ["me", "medium"], ["lo", "low"], ["in", "info"], ["un", "unknown"]] as const) expect(labels(t)[0], t).toBe(`Severity is ${s}`);
    expect(labels("c")).not.toContain("Severity is critical");
  });
  it("shop is a namespace, an alert or a word, in that order after the recognised ones", () => {
    const s = suggest("shop", NOW, ["dev", "stg"]);
    expect(s.map((x) => x.label)).toEqual(["Contains “shop”", "Namespace is shop", "Alert is shop"]);
    expect(s[0]!.note).toBe("in the alert, the namespace or the analysis");
    expect(s.map((x) => x.patch)).toEqual([{ q: "shop" }, { namespace: "shop" }, { alertname: "shop" }]);
  });
  it("a namespace only for a valid name, an alert only without a space", () => {
    expect(labels("Pod Crash")).toEqual(["Contains “Pod Crash”"]);
    expect(labels("PodCrash")).toEqual(["Contains “PodCrash”", "Alert is PodCrash"]);
    expect(labels("my-ns2")).toContain("Namespace is my-ns2");
    expect(labels("-bad")).not.toContain("Namespace is -bad");
  });
  it("a verdict by its words", () => {
    expect(suggest("worse", NOW, [])[0]).toMatchObject({ label: "A fix that made it worse", patch: { verdict: "worse" } });
    expect(labels("a fix that held")[0]).toBe("A fix that held");
    expect(suggest("a fix that did not", NOW, [])[0]!.patch).toEqual({ verdict: "unchanged" });
    expect(suggest("held", NOW, [])[0]!.patch).toEqual({ verdict: "recovered" });
  });
  it("a cluster by its name", () => {
    expect(suggest("st", NOW, ["dev", "stg"])[0]).toMatchObject({ label: "Cluster is stg", patch: { cluster: "stg" } });
    expect(labels("stg", ["dev", "stg"])).toContain("Cluster is stg");
    expect(labels("stg", [])).not.toContain("Cluster is stg");
  });
  it("a day is on, since and until that day, in the reader's calendar", () => {
    expect(labels("2026-12-09").slice(0, 3)).toEqual(["On Dec 9", "Since Dec 9", "Until Dec 9"]);
    expect(suggest("2026-12-09", NOW, []).slice(0, 3).map((s) => s.patch)).toEqual([
      { from: "2026-12-09", to: "2026-12-09" }, { from: "2026-12-09" }, { to: "2026-12-09" }]);
    expect(labels("2025-12-09")[0]).toBe("On Dec 9, 2025");
    expect(labels("2026-02-30")).toEqual(["Contains “2026-02-30”", "Namespace is 2026-02-30", "Alert is 2026-02-30"]);
  });
  it("today, yesterday and the last days by their beginnings", () => {
    expect(suggest("tod", NOW, [])[0]).toMatchObject({ label: "Today", patch: { from: "2026-12-22", to: "2026-12-22" } });
    expect(suggest("yes", NOW, [])[0]!.patch).toEqual({ from: "2026-12-21", to: "2026-12-21" });
    expect(suggest("last 7", NOW, [])[0]).toMatchObject({ label: "Last 7 days", patch: { from: "2026-12-16", to: null } });
    expect(suggest("last 30 d", NOW, [])[0]!.patch).toEqual({ from: "2026-11-23", to: null });
    expect(labels("la").slice(0, 2)).toEqual(["Last 7 days", "Last 30 days"]);
  });
  it("the reader's day, not UTC's: 20:00 UTC is already tomorrow in Jakarta", () => {
    expect(suggest("today", new Date("2026-12-22T20:00:00Z"), [])[0]!.patch).toEqual({ from: "2026-12-23", to: "2026-12-23" });
  });
});

describe("take", () => {
  it("returns to page 1 and keeps what the patch does not touch", () => {
    expect(take(f("namespace=shop&page=3"), { severity: "critical" })).toMatchObject({ namespace: "shop", severity: "critical", page: 1 });
  });
  it("never leaves a range backwards", () => {
    expect(take(f("to=2026-12-05"), { from: "2026-12-09" })).toMatchObject({ from: "2026-12-09", to: null });
    expect(take(f("from=2026-12-20"), { to: "2026-12-09" })).toMatchObject({ from: null, to: "2026-12-09" });
    expect(take(f("from=2026-12-01&to=2026-12-05"), { from: "2026-12-03" })).toMatchObject({ from: "2026-12-03", to: "2026-12-05" });
  });
});

describe("chipsOf", () => {
  const words = (qs: string) => chipsOf(f(qs), NOW).map((c) => c.label);
  it("one chip for each active filter, in the order of the address", () => {
    expect(words("q=etcd&cluster=dev&verdict=worse&severity=critical&namespace=shop&alertname=HighErrorRate&from=2026-12-09")).toEqual([
      "since Dec 9", "alert: HighErrorRate", "namespace: shop", "severity: critical", "verdict: worse", "cluster: dev", "contains “etcd”"]);
  });
  it("days: until, one day, a range, another year", () => {
    expect(words("to=2026-12-09")).toEqual(["until Dec 9"]);
    expect(words("from=2026-12-09&to=2026-12-09")).toEqual(["Dec 9"]);
    expect(words("from=2026-12-01&to=2026-12-09")).toEqual(["Dec 1 to Dec 9"]);
    expect(words("from=2025-12-01")).toEqual(["since Dec 1, 2025"]);
  });
  it("the state and the page are not chips; each chip says what removing it clears", () => {
    expect(words("resolved=true&page=2")).toEqual([]);
    const day = chipsOf(f("from=2026-12-01&to=2026-12-09"), NOW)[0]!;
    expect(day.clear).toEqual({ from: null, to: null });
  });
});

describe("the cause", () => {
  const causes = [{ id: 7, label: "Order cache grows without a bound" }, { id: 9, label: "Issuer is missing" }];
  it("is a chip with its label, or 'Cause #7' while no row has it", () => {
    expect(chipsOf(f("cause=7"), NOW, causes).map((c) => [c.label, c.clear])).toEqual([["cause: Order cache grows without a bound", { cause: null }]]);
    expect(chipsOf(f("cause=7"), NOW).map((c) => c.label)).toEqual(["Cause #7"]);
    expect(chipsOf(f("cause=8"), NOW, causes).map((c) => c.label)).toEqual(["Cause #8"]);
    expect(chipsOf(f("cause=abc"), NOW, causes)).toEqual([]);
  });
  it("comes after the free text, the namespace and the alert: Enter on a word still searches", () => {
    const labels = suggest("cache", NOW, [], causes).map((s) => s.label);
    expect(labels).toEqual(["Contains “cache”", "Namespace is cache", "Alert is cache", "Cause is Order cache grows without a bound"]);
    expect(suggest("cache", NOW, [], causes)[0]!.patch).toEqual({ q: "cache" });
  });
  it("is suggested when the text is part of a label at hand, in any case, and not otherwise", () => {
    expect(suggest("CACHE", NOW, [], causes).map((s) => s.label)).toContain("Cause is Order cache grows without a bound");
    expect(suggest("cache", NOW, [], causes).find((s) => s.label.startsWith("Cause is"))!.patch).toEqual({ cause: 7 });
    expect(suggest("zzz", NOW, [], causes).map((s) => s.label).filter((l) => l.startsWith("Cause is"))).toEqual([]);
    expect(suggest("cache", NOW, []).map((s) => s.label).filter((l) => l.startsWith("Cause is"))).toEqual([]);
    expect(suggest("", NOW, [], causes).map((s) => s.label).filter((l) => l.startsWith("Cause is"))).toEqual([]);
  });
});
