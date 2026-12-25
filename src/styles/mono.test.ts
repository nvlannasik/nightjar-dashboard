import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

// JetBrains Mono draws `->`, `-<`, `!=` and `--` as one sign: what is typed (kube-apiserver-<node>, --goaway-chance) must read as typed.
it("every rule that sets the mono typeface turns its ligatures off", () => {
  const dir = import.meta.dirname;
  const rules = readdirSync(dir).filter((f) => f.endsWith(".css")).flatMap((f) =>
    [...readFileSync(join(dir, f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ f, sel: m[1]!.trim(), body: m[2]! })));
  const mono = rules.filter((r) => /font-family:\s*var\(--font-mono\)/.test(r.body));
  expect(mono.length).toBeGreaterThan(0);
  expect(mono.filter((r) => !/font-variant-ligatures:\s*none/.test(r.body)).map((r) => `${r.f}: ${r.sel}`)).toEqual([]);
});
