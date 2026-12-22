import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useNow } from "./useNow";

beforeEach(() => vi.useFakeTimers({ now: new Date("2026-12-22T09:00:00Z") }));
afterEach(() => vi.useRealTimers());

it("ticks so a page left open keeps its '3m ago' honest", () => {
  const { result } = renderHook(() => useNow(60_000));
  expect(result.current.toISOString()).toBe("2026-12-22T09:00:00.000Z");
  act(() => { vi.advanceTimersByTime(60_000); });
  expect(result.current.toISOString()).toBe("2026-12-22T09:01:00.000Z");
});

it("stops ticking when the page unmounts", () => {
  const { unmount } = renderHook(() => useNow());
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});
