import { describe, expect, it } from "vitest";
import { STEPS, TIME } from "../test/unfinished";
import { analysisKind } from "./analysis";

describe("analysisKind", () => {
  it.each([[TIME], [STEPS], [TIME.replace("⚠️", "⚠")], [`\n  ${TIME}`]])("%#: an investigation that did not finish", (t) => {
    expect(analysisKind(t)).toBe("unfinished");
  });
  it("a section titled Root Cause is a cause found, in any dress", () => {
    expect(analysisKind("*⚡ TL;DR*\nx\n\n*📍 Root Cause*\ny")).toBe("found");
    expect(analysisKind("Talk.\n*Root Cause*\ny")).toBe("found");
  });
  it("a report wins over the notice that stands before it", () => {
    expect(analysisKind(`${TIME}\n\n*📍 Root Cause*\ny`)).toBe("found");
  });
  it("anything else is an analysis posted; a mention of the words is not a section", () => {
    expect(analysisKind("The pods restart.")).toBe("posted");
    expect(analysisKind("The root cause is the limit.")).toBe("posted");
    expect(analysisKind("The agent wrote: ⚠️ Investigation ran out")).toBe("posted");
    expect(analysisKind("*⚡ TL;DR*\nx\n\n*📊 Evidence*\ny")).toBe("posted");
  });
});
