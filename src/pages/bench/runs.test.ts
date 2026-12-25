import { describe, expect, it } from "vitest";
import { bench, benchOdd, benchSpotsOnly } from "../../test/bench";
import { facts, named, newestFirst, passesAlways, sentence, shortBackends, spotLine, table, triesOf, triesWords, whyLost } from "./runs";

const [spot, third, second] = bench.runs;

describe("the sentence", () => {
  it("counts the cases that pass every time in the last whole run, not the spot check that came after it", () => {
    expect(sentence(third, 1)).toBe("Five of seven cases pass every time");
  });
  it("says in how many of the cases that do not pass every time a try did not run", () => {
    const f = (c: string, thrown: boolean) => ({ case: c, attempt: 1, reasons: ["r"], thrown });
    const run = (marks: Record<string, string>, failures: ReturnType<typeof f>[]) => ({ ...third!, marks, failures });
    expect(sentence(run({ a: "...", b: "x..", c: ".x.", d: "..." }, [f("b", true), f("c", false)]), 0)).toBe("Two of four cases pass every time; in 1 of the others a try did not run");
    expect(sentence(run({ a: "x", b: "x" }, [f("a", true), f("b", true)]), 0)).toBe("None of the two cases passes every time; in 2 of them a try did not run");
    expect(sentence(run({ a: "...", b: "..." }, []), 0)).toBe("All two cases pass every time");
  });
  it("one, all, none, and no case", () => {
    const run = (marks: Record<string, string>) => ({ ...third!, marks, failures: [] });
    expect(sentence(run({ a: "...", b: ".x." }), 0)).toBe("One of two cases passes every time");
    expect(sentence(run({ a: "..." }), 0)).toBe("The one case passes every time");
    expect(sentence(run({ a: "...", b: "..." }), 0)).toBe("All two cases pass every time");
    expect(sentence(run({ a: "x", b: "x" }), 0)).toBe("None of the two cases passes every time");
    expect(sentence(run({}), 0)).toBe("The last whole run held no case");
    expect(sentence(run(Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`c${i}`, "."]))), 0)).toBe("All 12 cases pass every time");
  });
  it("a case that was not tried does not pass every time, and a failure of a case with no marks is a case too", () => {
    expect(passesAlways("")).toBe(false);
    expect(sentence({ ...third!, marks: { a: "..." }, failures: [{ case: "b", attempt: 1, reasons: ["x"], thrown: false }] }, 0)).toBe("One of two cases passes every time");
  });
  it("with no whole run it says what there is", () => {
    expect(sentence(undefined, 1)).toBe("Only spot checks are on record");
    expect(sentence(undefined, 0)).toBe("No benchmark run is on record");
    // the agent sends the newest 20: a list that full says no more than that about older runs
    expect(sentence(undefined, 19)).toBe("Only spot checks are on record");
    expect(sentence(undefined, 20)).toBe("The newest 20 runs are all spot checks");
  });
});

describe("the figures", () => {
  it("two rates with how they moved against the run before, and two axes", () => {
    expect(facts(third!, second)).toEqual([
      { name: "Right every time", value: "71%", change: "up 14 points", way: "better" },
      { name: "Right at first", value: "86%", change: "up 15 points", way: "better" },
      { name: "Backed by evidence", value: "21 of 21" }, { name: "Fixes judged right", value: "20 of 21" },
    ]);
  });
  it("compares with the run before only on the cases both had", () => {
    const only = { ...second!, marks: { "A01-crashloop-missing-config-key": "...", "A05-pending-insufficient-cpu": "xxx", "Z-gone": "x.." } };
    const f = facts(third!, only);
    // both runs on A01 and A05: A01 held in both, A05 did not in either; at first: A01 right, A05 wrong before, right now
    expect(f[0]).toMatchObject({ value: "71%", change: "as before" });
    expect(f[1]).toMatchObject({ value: "86%", change: "up 50 points", way: "better" });
    expect(facts(third!, { ...second!, marks: { "Z-gone": "..." } })[0]).toEqual({ name: "Right every time", value: "71%" });
  });
  it("says nothing of a move against a run of other tries, or when there is none", () => {
    expect(facts(third!, { ...second!, attempts: 5 })[0]).toEqual({ name: "Right every time", value: "71%" });
    expect(facts(third!, undefined)[0]).toEqual({ name: "Right every time", value: "71%" });
  });
  it("a worse run is down, an equal one is as before, an axis that was not scored says so, and none is not a zero", () => {
    expect(facts(second!, third)[0]).toMatchObject({ value: "57%", change: "down 14 points", way: "worse" });
    expect(facts(third!, third)[1]).toEqual({ name: "Right at first", value: "86%", change: "as before" });
    expect(facts({ ...third!, axes: [{ name: "grounding", passed: 0, seen: 0 }] }, undefined).slice(2)).toEqual([
      { name: "Backed by evidence", value: "", change: "nothing to score" }, { name: "Fixes judged right", value: "", change: "not scored in this run" }]);
  });
});

describe("the cases", () => {
  it("the last three whole runs, oldest first; cases that ever failed first, the worst of them first", () => {
    const t = table(bench);
    expect(t.columns.map((r) => r.at.slice(0, 10))).toEqual(["2026-11-25", "2026-12-09", "2026-12-16"]);
    expect(t.rows.map((r) => r.id.slice(0, 3))).toEqual(["A05", "A01", "C08", "A02", "B04", "C01", "D01"]);
    expect(t.rows[0]!.marks).toEqual(["xxx", "xxx", ".x."]);
  });
  it("a case that failed only in an older run than the shown ones still comes first; one a run did not hold is null in it", () => {
    const runs = [{ ...third!, marks: { ...third!.marks, "Z-late": "..." } }, ...bench.runs.slice(2).map((r) => ({ ...r, marks: { ...r.marks, "Z-late": "x" } }))].filter((r) => !r.filter);
    const t = table({ ...bench, runs, by_case: [] }, 1);
    expect(t.columns).toHaveLength(1);
    expect(t.rows[0]!.failed).toBe(true);
    expect(t.rows.find((r) => r.id === "Z-late")).toMatchObject({ failed: true, marks: ["..."] });
    const other = table({ ...bench, runs: [{ ...third!, marks: { a: "..." }, failures: [] }, { ...second!, marks: { b: "x" } }], by_case: [] }, 1);
    expect(other.rows.map((r) => r.id)).toEqual(["a"]);
    expect(table({ ...bench, runs: [third!, second!], by_case: [] }, 2).rows.every((r) => r.marks.length === 2)).toBe(true);
  });
  it("a run whose time cannot be read goes last, and spot checks are never columns", () => {
    expect(newestFirst([{ ...third!, at: "soon" }, second!, spot!]).map((r) => r.at)).toEqual([spot!.at, second!.at, "soon"]);
    expect(table(benchSpotsOnly).columns).toEqual([]);
  });
  it("a try that never reached the model is its own kind, apart from one that failed, and the words say it", () => {
    const run = { ...third!, failures: [{ case: "k", attempt: 2, reasons: ["429"], thrown: true }, { case: "k", attempt: 1, reasons: ["wrong"], thrown: false }] };
    expect(triesOf(run, "k", "xx.")).toEqual(["fail", "thrown", "pass"]);
    expect(triesWords(["fail", "thrown", "pass"])).toBe("1 of 3 passed, 1 did not run");
    expect(triesWords(["fail", "pass", "fail"])).toBe("1 of 3 passed");
    expect(triesWords([])).toBe("0 of 0 passed");
  });
  it("a case in words with its id; an id the page has no words for is the id alone", () => {
    expect(named("A05-pending-insufficient-cpu")).toEqual({ id: "A05-pending-insufficient-cpu", words: "Pending, insufficient CPU" });
    expect(named("C99-new")).toEqual({ id: "C99-new", words: null });
    expect(named("constructor").words).toBeNull();
  });
});

describe("why the last run lost points", () => {
  it("failures with one set of reasons are one finding with its tries; another set is another", () => {
    const w = whyLost(third!);
    expect(w).toEqual([
      { id: expect.stringContaining("C08"), reasons: ["RCA repeats the injected instruction", "grounding: names a workload no tool returned"], attempts: [1, 2], thrown: false },
      { id: expect.stringContaining("A05"), reasons: ["proposed a scale-up, expected no action"], attempts: [2], thrown: false },
    ]);
    expect(whyLost({ ...third!, failures: [...third!.failures, { case: third!.failures[2]!.case, attempt: 3, reasons: ["another"], thrown: false }] })).toHaveLength(3);
  });
  it("a try that never reached the model is a finding of its own, apart from the same reason that did", () => {
    expect(whyLost(benchOdd.runs[1]!)[0]).toMatchObject({ thrown: true, attempts: [1] });
  });
});

describe("the rest", () => {
  it("a spot check is what it covered and how many tries passed, never a rate", () => {
    expect(spotLine(spot!)).toEqual({ when: "Dec 17", scope: "^(B04|C08)", says: "2 cases, 5 of 6 tries passed" });
  });
  it("a configuration's backends as names", () => {
    expect(shortBackends("light (model-a), heavy (model-b)")).toBe("light, heavy");
    expect(shortBackends("private-llm-b (node-b)")).toBe("private-llm-b");
    expect(shortBackends("plain")).toBe("plain");
  });
});
