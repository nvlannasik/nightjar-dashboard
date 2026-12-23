import { describe, expect, it } from "vitest";
import { safeHref } from "./safeHref";

describe("safeHref", () => {
  it("follows http and https, normalised", () => {
    expect(safeHref("https://git.example/a b")).toBe("https://git.example/a%20b");
    expect(safeHref("http://git.example")).toBe("http://git.example/");
  });
  it.each(["javascript:alert(1)", "data:text/html,x", "ftp://x.example", "//x.example", "/relative", "not a url", "", null, undefined])(
    "is text for %s", (u) => { expect(safeHref(u)).toBeNull(); });
});
