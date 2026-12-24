import { expect, it } from "vitest";
import type { components } from "../api/schema";
import { progressView } from "./progress";

type Progress = components["schemas"]["Progress"];
const NOW = new Date("2026-12-22T09:00:00Z");
const at = (min: number) => new Date(NOW.getTime() + min * 60_000).toISOString();
const view = (stage: string, until: string | null = null) => progressView({ stage: stage as Progress["stage"], until }, NOW);

const CASES: [string, string | null, string[], string, string][] = [
  ["needs_you", at(20), ["done", "done", "needs", "todo"], "Needs you", "needs"],
  ["applying", null, ["done", "done", "working", "todo"], "Applying the fix", "working"],
  ["checking", at(3), ["done", "done", "working", "todo"], "Checking, 3 min left", "working"],
  ["not_held", null, ["done", "done", "failed", "todo"], "The fix did not hold", "failed"],
  ["held", null, ["done", "done", "done", "held"], "The fix held", "held"],
  ["no_fix", null, ["done", "done", "none", "todo"], "No fix under way", "none"],
  ["merged", null, ["done", "done", "none", "none"], "Merged into another", "none"],
  ["fixed_by_agent", null, ["done", "done", "done", "held"], "Fixed by the agent", "held"],
  ["fixed_by_person", null, ["done", "done", "done", "held"], "Fixed by on-call", "held"],
  ["after_fix", null, ["done", "done", "done", "done"], "Cleared after a fix", "cleared"],
  ["cleared", null, ["done", "done", "none", "done"], "Alert cleared", "cleared"],
];

it.each(CASES)("%s", (stage, until, steps, words, kind) => {
  expect(view(stage, until)).toEqual({ steps, words, kind });
});

it("a check says how long is left, and what it is when that is over or not set", () => {
  expect(view("checking", at(0.4)).words).toBe("Checking, under a minute left");
  expect(view("checking", at(1.5)).words).toBe("Checking, 2 min left");
  expect(view("checking", at(-1)).words).toBe("Checking, overdue");
  expect(view("checking", null).words).toBe("Pull request to merge");
});

it("an approval whose window is over is drawn as no fix: the agent refuses it", () => {
  expect(view("needs_you", at(-1))).toEqual(view("no_fix"));
  expect(view("needs_you", null).kind).toBe("needs");
});

it("a stage the page does not know reads its own text and has no colour", () => {
  const v = view("rolled_sideways");
  expect(v.words).toBe("Rolled sideways");
  expect(v.kind).toBe("none");
});

it("a time that cannot be read is like none", () => {
  expect(view("checking", "not a date").words).toBe("Pull request to merge");
  expect(view("needs_you", "garbage").kind).toBe("needs");
});

it("a missing or empty stage reads Unknown", () => {
  for (const stage of [null, undefined, "", "  ", 5]) {
    const v = progressView({ stage: stage as never, until: null }, NOW);
    expect(v.words).toBe("Unknown");
    expect(v.kind).toBe("none");
  }
});
