import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { closeFinder, openFinder, useFinderOpen } from "./finder";

afterEach(() => act(() => closeFinder()));

it("is closed until opened, tells every reader, and closes again", () => {
  const a = renderHook(() => useFinderOpen());
  const b = renderHook(() => useFinderOpen());
  expect([a.result.current, b.result.current]).toEqual([false, false]);
  act(() => openFinder());
  expect([a.result.current, b.result.current]).toEqual([true, true]);
  act(() => openFinder());
  expect(a.result.current).toBe(true);
  act(() => closeFinder());
  expect([a.result.current, b.result.current]).toEqual([false, false]);
});

it("a reader that left no longer listens", () => {
  const a = renderHook(() => useFinderOpen());
  a.unmount();
  act(() => openFinder());
  expect(a.result.current).toBe(false);
});
