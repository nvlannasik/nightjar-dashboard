// The states a page has besides its drawn one: nothing found, a read that failed, one that is old, one that is slow, a
// model name that is one long word. Each is made by answering a read differently over the fixtures.
const { run, fail, watch, wider, frames, controls } = require("./lib.cjs");

const UNAVAILABLE = { error: { code: "unavailable", message: "x" } };
const isList = (u) => u.pathname === "/api/v1/incidents";
const withState = (u, s) => isList(u) && u.searchParams.get("state") === s;
// The browser logs the 503 that these states answer with; that is the point of them.
const logs503 = (t) => /status of 50\d/.test(t);
const visible = (page) => page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));

async function states(b, servers) {
  const base = servers.drawn;
  const fixture = async (path) => (await (await fetch(`${base}/api/v1${path}`)).json());
  const ov = await fixture("/overview");
  const longModel = { ...ov, tokens: { ...ov.tokens, by_backend: ov.tokens.by_backend.map((l, i) => (i ? l : { ...l, model: "large3_next_80b_a3b_instruct_awq_4bit" })) } };
  const none = { items: [], total: 0, capped: false, has_more: false, clusters: ["dev", "stg"] };
  const list = (page, body, status = 200) => page.route(isList, (r) => r.fulfill({ status, json: body }));
  // [page, name, path, interception, what shows when it is ready, an action before the check, a check in the page]
  const STATES = [
    ["overview", "recent503", "/", (p) => p.route((u) => withState(u, "resolved"), (r) => r.fulfill({ status: 503, json: UNAVAILABLE })), "text=The resolved incidents could not be read", null, () => []],
    ["overview", "stale", "/", async (p) => {
      let n = 0;
      await p.route("**/api/v1/overview*", (r) => (++n === 1 ? r.continue() : r.fulfill({ status: 503, json: UNAVAILABLE })));
    }, ".nj-live", async (p) => { await visible(p); await p.waitForSelector(".nj-live[data-state=old]"); }, () => (document.querySelector(".nj-live").textContent.startsWith("Could not refresh") ? [] : ["the head does not say it could not refresh"])],
    ["overview", "longmodel", "/", (p) => p.route("**/api/v1/overview*", (r) => r.fulfill({ json: longModel })), "text=large3_next", null, () => []],
    ["incidents", "nothing", "/incidents?namespace=nope&verdict=worse", (p) => list(p, none), "text=Nothing found", null, () => []],
    ["incidents", "page999", "/incidents?page=999", (p) => list(p, { ...none, total: 54 }), "text=Nothing on page 999", null, () => []],
    ["incidents", "failed", "/incidents?from=2026-12-20&to=2026-12-01", (p) => list(p, UNAVAILABLE, 503), "text=The incidents could not be read", null, () => []],
    ["incidents", "loading", "/incidents?severity=critical", (p) => p.route(isList, (r) => setTimeout(() => r.continue().catch(() => {}), 4000)), ".nj-rows[role=status]", null, () => []],
    ["incidents", "stale", "/incidents", async (p) => {
      let n = 0;
      await p.route(isList, (r) => (++n === 1 ? r.continue() : r.fulfill({ status: 503, json: UNAVAILABLE })));
    }, ".nj-rows a", async (p) => { await visible(p); await p.waitForSelector(".nj-live[data-state=old]"); }, () => []],
    ["incidents", "capped", "/incidents?page=2", async (p) => { await list(p, { ...(await fixture("/incidents")), total: 5000, capped: true }); }, "text=5,000+", null, () => []],
  ];
  for (const [pg, name, path, setup, ready, act, check] of STATES) for (const [w, scheme] of [[1440, "light"], [390, "light"], [390, "dark"]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: w < 500 ? 844 : 900 }, colorScheme: scheme });
    const page = await watch(await ctx.newPage(), `${pg} ${name} ${w} ${scheme}`, logs503);
    await setup(page);
    await page.goto(`${base}${path}`);
    await page.waitForSelector(ready);
    if (name !== "loading") await page.waitForLoadState("networkidle");
    if (act) await act(page);
    const problems = [...await page.evaluate(check), ...await page.evaluate(wider), ...await page.evaluate(frames)];
    await page.screenshot({ path: `${run.out}/${pg}-${name}-${w}-${scheme}.png`, fullPage: true });
    console.log(pg, name, w, scheme, problems.length ? problems.join("; ") : "ok");
    if (problems.length) fail();
    await page.csp();
    await ctx.close();
  }
  await users(b, base);
}

// The users page with names as long as the API allows, and the dialogs of its rows, on a table (1440) and on a phone (390).
async function users(b, base) {
  const me = { id: 1, username: "alice", display_name: "Alice Admin", email: "alice@example.com", role: "admin", disabled: false, created_at: "2026-12-01T00:00:00Z", last_login_at: "2026-12-21T01:00:00Z" };
  const long = { ...me, id: 9, username: "x".repeat(32), display_name: "Bartholomew-Alexander ".repeat(5).trim(), email: `${"e".repeat(60)}@example.com`, role: "read_only", last_login_at: null };
  const items = [me, { ...me, id: 2, username: "bob", display_name: "Bob", email: null, role: "developer" }, { ...me, id: 3, username: "tari", display_name: "", disabled: true, role: "read_only", last_login_at: null }, long];
  for (const [w, mobile] of [[1440, false], [390, true]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: 844 }, colorScheme: "light", isMobile: mobile, hasTouch: mobile });
    const page = await watch(await ctx.newPage(), `users long names ${w}`);
    await page.route("**/api/v1/users", (r) => r.fulfill({ json: { items } }));
    await page.goto(`${base}/users`);
    await page.waitForSelector("table");
    await page.waitForLoadState("networkidle");
    await page.screenshot({ path: `${run.out}/users-long-${w}.png`, fullPage: true });
    const bad = [...await page.evaluate(wider), ...await page.evaluate(frames)];
    // A row's own menu is reachable and its dialogs fit the window; the fields are 16px (iOS zooms a smaller one) and the first has the focus.
    for (const [item, dialog] of [["Change the role", "Change the role of Bob"], ["New password", "New password for Bob"], ["Disable the account", "Sign Bob out and disable the account?"]]) {
      await page.click('button[aria-label="Actions for bob"]');
      await page.click(`[role=menuitem]:has-text("${item}")`);
      await page.waitForSelector(`[role=dialog][aria-labelledby]`);
      await page.waitForTimeout(350);
      const d = await page.evaluate((title) => {
        const el = document.querySelector("[role=dialog]");
        const r = el.getBoundingClientRect();
        const first = el.querySelector("input:not([type=hidden]):not([type=radio]), select, textarea");
        return {
          title: el.getAttribute("aria-labelledby") && document.getElementById(el.getAttribute("aria-labelledby")).textContent,
          fits: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight,
          font: first ? getComputedStyle(first).fontSize : "16px", focused: first ? document.activeElement === first : true,
        };
      });
      if (d.title !== dialog) bad.push(`the dialog is "${d.title}", not "${dialog}"`);
      if (!d.fits) bad.push(`"${dialog}" does not fit the window`);
      if (d.font !== "16px") bad.push(`the first field of "${dialog}" is ${d.font}`);
      if (!d.focused) bad.push(`the first field of "${dialog}" has no focus`);
      await page.keyboard.press("Escape");
      await page.waitForSelector("[role=dialog]", { state: "detached" });
      // The focus is back on the row's own button, not on the page's body.
      await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Actions for bob", null, { timeout: 2000 }).catch(() => bad.push(`the focus did not return to the row after "${dialog}"`));
    }
    // A result is seen where the reader is: with the table scrolled to its last row, the panel stands in the window.
    await page.route((u) => u.pathname.startsWith("/api/v1/users/"), (r) => r.fulfill(r.request().method() === "DELETE" ? { status: 204 } : { json: items[0] }));
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    await page.click(`button[aria-label="Actions for ${long.username}"]`);
    await page.click('[role=menuitem]:has-text("Sign out everywhere")');
    await page.waitForSelector("[role=dialog]");
    await page.waitForTimeout(750); // the confirm button takes no press in its first 600 ms
    await page.click('[role=dialog] button:has-text("Sign")');
    await page.waitForSelector(".nj-panel");
    await page.waitForTimeout(300);
    const at = await page.evaluate(() => { const r = document.querySelector(".nj-panel").getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom), innerHeight, scrollY]; });
    if (!(at[0] >= 0 && at[1] <= at[2])) bad.push(`the result is not in the window (${at[0]}..${at[1]} of ${at[2]}, scrolled to ${at[3]})`);
    await page.screenshot({ path: `${run.out}/users-result-${w}.png` });
    console.log("users long names", w, bad.length ? bad.join("; ") : "ok");
    if (bad.length) fail();
    await page.csp();
    await ctx.close();
  }
}

module.exports = { states };
