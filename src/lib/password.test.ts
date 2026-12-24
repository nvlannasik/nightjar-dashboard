import { describe, expect, it } from "vitest";
import { proposalBits, proposePassword, randomBelow, WORDS_IN_PASSWORD } from "./password";
import { PASSWORD_WORDS } from "./passwordWords";

describe("the words", () => {
  it("are plain: 512 or more, four to eight letters, lower case, each once", () => {
    expect(PASSWORD_WORDS.length).toBeGreaterThanOrEqual(512);
    for (const w of PASSWORD_WORDS) expect(w).toMatch(/^[a-z]{4,8}$/);
    expect(new Set(PASSWORD_WORDS).size).toBe(PASSWORD_WORDS.length);
  });
});

describe("proposePassword", () => {
  it("holds at least 44 bits: four words from the list and two digits (4 x log2(1074) + log2(100) is about 46.9)", () => {
    expect(proposalBits()).toBeGreaterThanOrEqual(44);
  });
  it("has no word nobody wants to hand to a colleague", () => {
    for (const w of ["rifle", "knife", "sword", "hunt", "razor", "tackle", "blade", "blast", "knob", "tart", "fairy", "dwarf"]) expect(PASSWORD_WORDS).not.toContain(w);
  });
  it("is four listed words and two digits, joined with dashes, and passes the API's 12 to 128", () => {
    for (let i = 0; i < 200; i++) {
      const p = proposePassword();
      const parts = p.split("-");
      expect(parts).toHaveLength(WORDS_IN_PASSWORD + 1);
      parts.slice(0, -1).forEach((w) => expect(PASSWORD_WORDS).toContain(w));
      expect(parts.at(-1)).toMatch(/^\d\d$/);
      expect(p.length).toBeGreaterThanOrEqual(12);
      expect(p.length).toBeLessThanOrEqual(128);
    }
  });
  it("is drawn, not repeated", () => {
    expect(new Set(Array.from({ length: 20 }, () => proposePassword())).size).toBeGreaterThan(18);
  });
});

describe("randomBelow", () => {
  it("throws away a draw from the uneven tail instead of folding it with a modulo", () => {
    // 2^32 mod 3 = 1: only the draw 4294967295 is in the tail. It is skipped; the next one counts.
    const draws = [4294967295, 7];
    let at = 0;
    expect(randomBelow(3, (a) => { a[0] = draws[at++]!; })).toBe(1);
    expect(at).toBe(2);
  });
  it("stays in range and reaches every value", () => {
    const seen = new Set<number>();
    for (let i = 0; i < 2000; i++) seen.add(randomBelow(100));
    expect(Math.min(...seen)).toBe(0);
    expect(Math.max(...seen)).toBe(99);
    expect(seen.size).toBe(100);
  });
});
