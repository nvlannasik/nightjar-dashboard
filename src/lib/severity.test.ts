import { expect, it } from "vitest";
import { severityClass } from "./severity";

it("critical, warning or high, and everything else, in any case of letters", () => {
  expect(severityClass("critical")).toBe("critical");
  expect(severityClass("CRITICAL")).toBe("critical");
  expect(severityClass("warning")).toBe("warning");
  expect(severityClass("High")).toBe("warning");
  for (const s of ["medium", "low", "info", "", "unknown", null]) expect(severityClass(s)).toBe("lower");
});
