import { expect, it } from "vitest";
import { count, openSentence } from "./words";

it("counts in words up to ten, then in digits", () => {
  expect([1, 2, 10, 11, 54].map(count)).toEqual(["One", "Two", "Ten", "11", "54"]);
});

it.each([
  [0, 0, "All quiet. Nothing is open."],
  [1, 0, "One incident is open."],
  [3, 1, "Three incidents are open. One is waiting for you."],
  [3, 2, "Three incidents are open. Two are waiting for you."],
  [1, 1, "One incident is open and waiting for you."],
  [2, 2, "Two incidents are open and waiting for you."],
  [14, 0, "14 incidents are open."],
])("openSentence(%i, %i)", (open, waiting, text) => {
  expect(openSentence(open, waiting)).toBe(text);
});

it("all quiet only on a read of the last five minutes; an older one says what it knew then", () => {
  expect(openSentence(0, 0, 4 * 60_000)).toBe("All quiet. Nothing is open.");
  expect(openSentence(0, 0, 12 * 60_000)).toBe("Nothing was open 12 minutes ago.");
  expect(openSentence(2, 0, 12 * 60_000)).toBe("Two incidents are open.");
});
