import { describe, expect, it } from "vitest";
import { checksOf, latencies, sentence } from "./gates";
import { GATE_NAMES } from "../../test/gates";
import { KNOWN } from "./words";

const row = (name: string, outcome: string, d7: number, d30: number) => ({ name, outcome, d7, d30 });
const by = (rows: ReturnType<typeof row>[], name: string) => checksOf(rows).find((c) => c.name === name)!;

describe("what a check did", () => {
  it("a nudge's three fates are counted against the nudge, never as the check stepping in", () => {
    const c = by([row("log-gap", "nudge", 7, 31), row("log-gap", "accepted", 5, 21), row("log-gap", "restored", 1, 6), row("log-gap", "kept-earlier", 1, 4)], "log-gap");
    expect([c.d7, c.d30]).toEqual([7, 31]);
    expect(c.then).toEqual(["21 used the new answer", "6 went back to the earlier answer, nothing new was read", "4 went back to the earlier answer, the new one was worse"]);
  });
  it("an outcome in which the check left the answer alone is said, and not counted as stepping in", () => {
    const c = by([row("confidence-cap", "capped", 9, 38), row("confidence-cap", "kept-high", 30, 120)], "confidence-cap");
    expect([c.d7, c.d30]).toEqual([9, 38]);
    expect(c.then).toEqual(["38 capped", "120 left High as it was"]);
    expect(by([row("rca-structure", "card", 40, 100)], "rca-structure")).toMatchObject({ d7: 0, d30: 0 });
  });
  it("a check the map does not know is shown by its name, with its outcomes as they came and counted", () => {
    const c = by([row("new-check", "vetoed", 2, 5), row("new-check", "nudge", 1, 1)], "new-check");
    expect(c).toMatchObject({ title: "new-check", does: null, d7: 3, d30: 6 });
    expect(c.then).toEqual(["1 nudge", "5 vetoed"]);
  });
  it("an outcome the map does not know of a check it knows is kept and counted, after the known ones", () => {
    const c = by([row("repeat-call", "weird", 1, 2), row("repeat-call", "memo", 4, 9)], "repeat-call");
    expect([c.d7, c.d30, c.then]).toEqual([5, 11, ["9 answered from memory", "2 weird"]]);
  });
  it("the busiest over 30 days comes first, and a check with only fates in the window comes last and is still listed", () => {
    const names = checksOf([row("a-new", "x", 0, 1), row("repeat-call", "memo", 41, 173), row("log-gap", "accepted", 0, 2)]).map((c) => c.name);
    expect(names).toEqual(["repeat-call", "a-new", "log-gap"]);
  });
  it("every check of the agent's closed list has its words, and each outcome of the map has a phrase or is the nudge", () => {
    for (const g of GATE_NAMES) expect(KNOWN[g], g).toBeDefined();
    for (const [name, k] of Object.entries(KNOWN)) for (const [o, v] of Object.entries(k.out)) expect(v.then !== null || o === "nudge", `${name} ${o}`).toBe(true);
  });
});

describe("the sentence", () => {
  const cs = checksOf([row("repeat-call", "memo", 41, 173), row("confidence-cap", "capped", 9, 38), row("log-gap", "nudge", 7, 31)]);
  it("names the two checks with the most to say this week", () => {
    expect(sentence(31, cs)).toBe("The same-call check answered 41 repeated calls from memory this week, and 9 answers were lowered from High to Medium");
  });
  it("one check, one investigation", () => {
    expect(sentence(1, checksOf([row("deadline", "forced", 1, 1)]))).toBe("The time limit ended 1 run this week");
  });
  it("a refusal of a fix that another check already counted is not chosen beside it", () => {
    const c = checksOf([row("proposal", "refused-hidden", 9, 9), row("remediation-image", "refused", 7, 7), row("deadline", "forced", 2, 2)]);
    expect(sentence(5, c)).toBe("7 proposed fixes were refused (image not seen) this week, and the time limit ended 2 runs");
    expect(sentence(5, checksOf([row("proposal", "refused-hidden", 9, 9)]))).toBe("9 proposed fixes were refused this week");
  });
  it("a round of refused calls is a round", () => {
    expect(sentence(5, checksOf([row("scope-lock", "refused", 3, 3)]))).toBe("The scope check refused calls outside the question's namespace in 3 rounds this week");
    expect(by([row("scope-lock", "refused", 1, 4)], "scope-lock").then).toEqual(["4 rounds refused"]);
  });
  it("a run that ended without a new answer is not said to have ended with an apology", () => {
    expect(by([row("iteration-ceiling", "exhausted", 1, 2), row("deadline", "apology", 1, 1)], "deadline").then).toEqual(["1 ended without a new answer"]);
    expect(by([row("iteration-ceiling", "exhausted", 1, 2)], "iteration-ceiling").then).toEqual(["2 ended without a new answer"]);
  });
  it("a quiet week, and no investigation", () => {
    expect(sentence(31, checksOf([row("deadline", "forced", 0, 3)]))).toBe("In 31 investigations this week no check had to step in");
    expect(sentence(0, cs)).toBe("No investigation is on record this week");
  });
});

describe("how long a model takes", () => {
  const l = latencies([{ backend: "a", calls: 41, p50_ms: 3900, p95_ms: 9000 }, { backend: "b", calls: 214, p50_ms: 21_400, p95_ms: 88_000 }]);
  it("puts every backend on one scale, the middle as a mark and the bar up to the slowest 5%", () => {
    expect(l[1]).toMatchObject({ left: expect.closeTo(24.3, 1), width: expect.closeTo(75.7, 1) });
    expect(l[0]!.left + l[0]!.width).toBeCloseTo(10.2, 1);
    expect(l[0]!.says).toBe("half under 3.9s, the slowest 5% over 9.0s");
  });
  it("a backend with fewer than 20 timed calls has no 5%: its slowest call is said", () => {
    expect(latencies([{ backend: "a", calls: 19, p50_ms: 3900, p95_ms: 9000 }])[0]!.says).toBe("half under 3.9s, the slowest took 9.0s");
    expect(latencies([{ backend: "a", calls: 20, p50_ms: 3900, p95_ms: 9000 }])[0]!.says).toBe("half under 3.9s, the slowest 5% over 9.0s");
  });
  it("a middle above the slowest 5% (it cannot be) draws no negative bar, and no call is a scale of one", () => {
    expect(latencies([{ backend: "a", calls: 1, p50_ms: 5, p95_ms: 3 }])[0]!.width).toBe(0);
    expect(latencies([])).toEqual([]);
  });
});

it("the text before a report that was cut is said, and is not a check stepping in", () => {
  const c = checksOf([{ name: "rca-preface", outcome: "cut", d7: 4, d30: 9 }])[0]!;
  expect(c).toMatchObject({ title: "Text before the report", d7: 0, d30: 0, then: ["9 had what the model wrote before the report left out"] });
  expect(c.does).not.toBeNull();
});
