import { createServer as http } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, it } from "vitest";
import { createServer } from "vite";
import config from "../../vite.config";

// The agent compares Origin with Host: a dev proxy that rewrites Host makes every sign-in a 403 csrf.
it("the dev proxy keeps the browser's Host", async () => {
  const agent = http((req, res) => res.end(req.headers.host)).listen(0, "127.0.0.1");
  await new Promise((r) => agent.once("listening", r));
  const target = `http://127.0.0.1:${(agent.address() as AddressInfo).port}`;
  const entry = config.server!.proxy!["/api/v1"]!;
  const vite = await createServer({
    configFile: false, logLevel: "silent",
    server: { host: "127.0.0.1", port: 0, proxy: { "/api/v1": typeof entry === "string" ? target : { ...entry, target } } },
  });
  try {
    await vite.listen();
    const { port } = vite.httpServer!.address() as AddressInfo;
    const res = await fetch(`http://127.0.0.1:${port}/api/v1/x`);
    expect(await res.text()).toBe(`127.0.0.1:${port}`);
  } finally {
    await vite.close();
    agent.close();
  }
});
