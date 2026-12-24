import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(import.meta.dirname, "..");
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const all = walk(SRC);
const code = all.filter((f) => /\.tsx?$/.test(f) && !/\.(test|d)\.tsx?$/.test(f) && !f.includes("/test/"));
const sheets = all.filter((f) => f.endsWith(".css"));

const literals = (s: string) => [...s.matchAll(/"([^"\n]*)"|'([^'\n]*)'|`([^`\n]*)`/g)].map((m) => m[1] ?? m[2] ?? m[3] ?? "");

/** The class names the source prints: what `className` and `cx(...)` are given, and any `nj-` word in a string. */
export function classesUsed(source: string): Set<string> {
  const out = new Set<string>();
  const add = (text: string, only?: RegExp) => text.split(/\s+/).filter((t) => /^-?[a-z][\w-]*$/i.test(t) && (!only || only.test(t))).forEach((t) => out.add(t));
  for (const m of source.matchAll(/className=(?:"([^"]*)"|\{([^}]*)\})/g)) {
    if (m[1] !== undefined) add(m[1]);
    else literals(m[2]!).forEach((l) => add(l.replace(/\$\{[^}]*\}/g, " ")));
  }
  for (const m of source.matchAll(/\bcx\(([^)]*)\)/g)) literals(m[1]!).forEach((l) => add(l));
  for (const l of literals(source)) add(l.replace(/\$\{[^}]*\}/g, " "), /^nj-/);
  return out;
}

/** The unions of string literals a file declares (`type Kind = "a" | "b"`): the closed sets a class name may be built from. */
export const unionsOf = (source: string): string[][] =>
  [...source.matchAll(/type\s+\w+\s*=\s*((?:"[\w-]+"\s*\|?\s*)+);/g)].map((m) => [...m[1]!.matchAll(/"([\w-]+)"/g)].map((x) => x[1]!));

/** The class selectors the stylesheets have (comments are cut first). */
export const classesDefined = (css: string): Set<string> =>
  new Set([...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/\.(-?[a-z_][\w-]*)/gi)].map((m) => m[1]!));

// Words that look like a class and are not: the key the theme is kept under in localStorage.
const NOT_CLASSES = new Set(["nj-theme"]);

describe("class names", () => {
  it("none in the source is missing from the stylesheets", () => {
    const defined = new Set(sheets.flatMap((f) => [...classesDefined(readFileSync(f, "utf8"))]));
    const missing = code.flatMap((f) => {
      const source = readFileSync(f, "utf8");
      // A name that ends in a dash is the front of one built at run time (`nj-btn--${kind}`): the file has the closed set
      // of its values (a union type of string literals), and front + each value must be a class.
      const unions = unionsOf(source);
      const has = (c: string) => NOT_CLASSES.has(c) || (c.endsWith("-") ? unions.some((u) => u.every((v) => defined.has(c + v))) : defined.has(c));
      return [...classesUsed(source)].filter((c) => !has(c)).map((c) => `${f.slice(SRC.length + 1)}: ${c}`);
    });
    expect(missing).toEqual([]);
  });
  it("finds what it looks for: a class in className, in cx and in a bare string, and a missing one", () => {
    const src = 'const a = <p className="x-one nj-two" />; const b = cx("nj-three", on && "nj-four"); const c = { k: "nj-five", n: "plain words" };';
    expect([...classesUsed(src)].sort()).toEqual(["nj-five", "nj-four", "nj-three", "nj-two", "x-one"]);
    expect(unionsOf('type Kind = "a" | "b-c"; type N = number; type W = "x";')).toEqual([["a", "b-c"], ["x"]]);
    expect(classesDefined("/* .gone */ .nj-a:hover > .nj-b::before, .nj-c[data-x] { margin: .5em }")).toEqual(new Set(["nj-a", "nj-b", "nj-c"]));
  });
});
