import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useNowAt } from "./useNow";

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-22T09:00:00Z")); });
afterEach(() => vi.useRealTimers());

function ticks(fast: string[], slow: string[], ms: number): number {
  let n = 0;
  renderHook(() => { n++; return useNowAt(fast, slow); });
  const before = n;
  // one second at a time: a render must happen between two timers for the next one to be scheduled
  for (let t = 0; t < ms; t += 1000) act(() => { vi.advanceTimersByTime(1000); });
  return n - before;
}

describe("useNowAt", () => {
  it("ticks every second while a proposal's window is ahead", () => {
    expect(ticks(["2026-12-22T09:30:00Z"], [], 10_000)).toBe(10);
  });
  it("ticks every ten seconds for a countdown that is not a decision", () => {
    expect(ticks([], ["2026-12-22T09:03:00Z"], 60_000)).toBe(6);
  });
  it("wakes at the deadline itself, in between ticks", () => {
    const { result } = renderHook(() => useNowAt([], ["2026-12-22T09:00:03Z"]));
    const seen = result.current.getTime();
    for (let t = 0; t < 4; t++) act(() => { vi.advanceTimersByTime(1000); });
    expect(result.current.getTime()).toBeGreaterThan(seen + 3000);
  });
  it("with nothing ahead it ticks once a minute", () => {
    expect(ticks([], [], 180_000)).toBe(3);
  });
});
