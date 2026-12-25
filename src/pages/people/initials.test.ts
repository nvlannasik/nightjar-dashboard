import { describe, expect, it } from "vitest";
import { initials } from "./initials";

describe("the letter in a person's circle", () => {
  it("is the first letter of the name, in capitals, whether it has one word or several", () => {
    expect(initials("Rina Example")).toBe("R");
    expect(initials("cher")).toBe("C");
    expect(initials("Dina Ayu Pratiwi")).toBe("D");
  });
  it("is the whole first character of a script that has no capitals, and a letter with its accent", () => {
    expect(initials("田中 太郎")).toBe("田");
    expect(initials("علي")).toBe("ع");
    expect(initials("élodie")).toBe("É");
    expect(initials("élodie")).toBe("É");
  });
  it("skips what is not a letter or a number: an emoji, a bracket, a space", () => {
    expect(initials("🚀 deploy bot")).toBe("D");
    expect(initials("  [ops] Dina")).toBe("O");
    expect(initials("42nd street")).toBe("4");
  });
  it("is a question mark for no name, and for a name with nothing to read in it", () => {
    expect(initials("")).toBe("?");
    expect(initials("   ")).toBe("?");
    expect(initials("🚀🔥")).toBe("?");
    expect(initials(null)).toBe("?");
  });
});
