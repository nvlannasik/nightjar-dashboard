import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const doc = readFileSync("docs/parity.md", "utf8");

// The old dashboard's addresses, as its router matched them, and the ones of the new app: docs/parity.md must name each.
const OLD = ["/", "/incidents", "/incidents/:id", "/incidents/:id/postmortem", "/incidents/:id/postmortem.md", "/postmortems", "/digests", "/nodes", "/nodes/c/:name", "/nodes/h/:id",
  "/topology", "/cluster", "/memory", "/memory/alert", "/memory/threads", "/memory/threads/:ts", "/harness", "/harness/:gate", "/bench", "/context", "/context/:skill", "/prompt", "/people",
  "/api/trace/:ts", "/api/replay-candidates", "/login", "/logout", "/theme/auto", "/assets/*", "/healthz"];
const NEW = ["/users", "/account", "/more", "/sign-in"];

describe("docs/parity.md", () => {
  it.each([...OLD, ...NEW])("accounts for %s", (a) => {
    expect(doc).toContain(`\`${a}\``);
  });
});
