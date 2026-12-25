// axe-core (WCAG 2.0 A and AA, 2.1 AA) on every page and on every dialog that opens, in both schemes at 390 and 1440.
// The library runs in the page through the debugger (page.evaluate), which the page's CSP does not govern.
const axe = require("axe-core");
const { run, fail, watch } = require("./lib.cjs");
const { PAGES } = require("./pages.cjs");

// The users page as states.cjs draws it: the rows' own dialogs are for another person than the signed-in one.
const ME = { id: 1, username: "alice", display_name: "Alice Admin", email: "alice@example.com", role: "admin", disabled: false, created_at: "2026-12-01T00:00:00Z", last_login_at: "2026-12-21T01:00:00Z" };
const USERS = [ME, { ...ME, id: 2, username: "bob", display_name: "Bob", email: null, role: "developer" }];

const TAGS = ["wcag2a", "wcag2aa", "wcag21aa"];

async function scan(page, tag, bad) {
  await page.evaluate(axe.source);
  const found = await page.evaluate((tags) => window.axe.run(document, { runOnly: { type: "tag", values: tags } }).then((r) => r.violations.map((v) => ({
    id: v.id, impact: v.impact, nodes: v.nodes.slice(0, 3).map((n) => `${n.target.join(" ")} ${n.any.map((c) => c.data && c.data.contrastRatio ? `contrast ${c.data.contrastRatio} (${c.data.fgColor} on ${c.data.bgColor})` : "").join("")}`.trim()), count: v.nodes.length,
  }))), TAGS);
  for (const v of found) bad.push(`${tag}: ${v.id} (${v.impact}, ${v.count}) ${v.nodes.join(" | ")}`);
}

// The menu's item is chosen with the keyboard: on a phone the menu may reach past the window, where a click finds it covered.
async function rowMenu(p, item) {
  await p.click('button[aria-label="Actions for bob"]');
  await p.locator(`[role=menuitem]:has-text("${item}")`).focus();
  await p.keyboard.press("Enter");
}

// [name, path, how to open a dialog on it, a text to wait for]
const DIALOGS = [
  ["approve", "/incidents/302", async (p) => { await p.click('.nj-block button:has-text("Approve")'); }],
  ["reject", "/incidents/302", async (p) => { await p.click('.nj-block button:has-text("Reject")'); }],
  ["add a user", "/users", async (p) => { await p.click('button:has-text("Add a user")'); }],
  ["change the role", "/users", (p) => rowMenu(p, "Change the role")],
  ["new password", "/users", (p) => rowMenu(p, "New password")],
  ["disable", "/users", (p) => rowMenu(p, "Disable the account")],
  ["finder", "/", async (p) => { await p.keyboard.press("Control+k"); }],
];

async function axeRun(b, servers) {
  // AXE_ONLY=<light|dark> halves a run on a small machine.
  for (const scheme of ["light", "dark"].filter((s) => !process.env.AXE_ONLY || s === process.env.AXE_ONLY)) for (const width of [390, 1440]) {
    const ctx = await b.newContext({ viewport: { width, height: width < 500 ? 844 : 900 }, colorScheme: scheme });
    for (const [name, path, state = "drawn"] of PAGES) {
      const page = await watch(await ctx.newPage(), `axe ${name} ${width} ${scheme}`, (t) => /status of 404/.test(t) || (name === "kube-down" && /status of 503/.test(t)));
      await page.goto(`${servers[state] || servers.drawn}${path}`);
      await page.waitForSelector("main h1");
      await page.waitForLoadState("networkidle");
      const bad = [];
      await scan(page, name, bad);
      console.log("axe", name, width, scheme, bad.length ? bad.join("; ") : "ok");
      if (bad.length) fail();
      await page.close();
    }
    for (const [name, path, open] of DIALOGS) {
      // incident 302 has no harness in the fixtures: the page asks, is told 404, and the browser logs it
      const page = await watch(await ctx.newPage(), `axe dialog ${name} ${width} ${scheme}`, (t) => /status of 404/.test(t));
      if (path === "/users") await page.route("**/api/v1/users", (r) => r.fulfill({ json: { items: USERS } }));
      await page.goto(`${servers.drawn}${path}`);
      await page.waitForSelector("main h1");
      await page.waitForLoadState("networkidle");
      const bad = [];
      try {
        await open(page);
        await page.waitForSelector("[role=dialog]");
        await page.waitForTimeout(450);
        await scan(page, `dialog ${name}`, bad);
      } catch (e) { bad.push(`dialog ${name} threw: ${String(e.message).split("\n")[0]}`); }
      console.log("axe dialog", name, width, scheme, bad.length ? bad.join("; ") : "ok");
      if (bad.length) fail();
      await page.close();
    }
    await ctx.close();
  }
}

module.exports = { axeRun };
