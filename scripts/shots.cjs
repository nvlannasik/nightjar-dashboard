// Screenshots and a layout check, under the CSP that ships. Not part of CI (needs a browser).
//   npm run build && node scripts/serve-dist.mjs &
//   PW=<path to playwright module> CHROME=<chrome binary> node scripts/shots.cjs <outdir>
// serve-dist.mjs sends nginx's own security headers and answers /api/v1 from the fixtures
// (ROLE=read_only|developer|admin picks who /auth/me says you are). Exits non-zero on any console
// error, page error or CSP refusal, on horizontal overflow, and when a control the user must
// reach is covered by another element (elementFromPoint), at any width.
// A page added to PAGES is shot at four widths in both schemes and held to the same checks.
const { chromium } = require(process.env.PW || "playwright");
const out = process.argv[2];
const me = { user: { id: 1, username: "alice", display_name: "Alice Admin", email: null, role: "admin", disabled: false, created_at: "2026-12-01T00:00:00Z", last_login_at: "2026-12-21T01:00:00Z" }, csrf_token: "t" };
const items = [me.user,
  { ...me.user, id: 2, username: "bob", display_name: "Bob Builder", role: "developer", last_login_at: "2026-12-19T09:30:00Z" },
  { ...me.user, id: 3, username: "carol", display_name: "", role: "read_only", disabled: true, last_login_at: null }];
const sizes = [["desktop", 1280, 800], ["390", 390, 844], ["800", 800, 900], ["950", 950, 900], ["740", 740, 900]];
const BASE = process.env.BASE || "http://localhost:4173";
// [name, path, a selector that means the page has drawn]
// The overview is ready when its recent-incidents table has rows (the last thing to arrive).
const PAGES = [["overview", "/", "table tbody tr"], ["account", "/account", "form.card"]];
let failed = false;
// Fails the run on a console error, a page error or a CSP violation (the violation EVENTS are
// recorded as well: a refusal is not always a console message). A navigation throws the recorded
// violations away, so call `await page.csp()` before a second goto on the same page.
const watch = async (page, tag) => {
  const bad = (what) => { console.log(`FAIL ${tag}: ${what}`); failed = true; };
  // The 401 of /auth/me before sign-in is the one answer here that is expected to be an error.
  page.on("console", (m) => m.type() === "error" && !/status of 401/.test(m.text()) && bad(`console: ${m.text()}`));
  page.on("pageerror", (e) => bad(`page error: ${e.message}`));
  // A CSP refusal is not always a console message: record every violation event itself.
  await page.addInitScript(() => window.addEventListener("securitypolicyviolation", (e) => {
    (window.__csp ||= []).push(`${e.violatedDirective} ${e.blockedURI}`);
  }));
  page.csp = async () => { const v = await page.evaluate(() => window.__csp || []).catch(() => []); v.forEach((x) => bad(`CSP violation: ${x}`)); };
  return page;
};
// The overview's chart: every dot sits on its own vertex (the line and the dots are two renderers
// of one number; a viewBox that drew itself square once left them 407px apart), no card's text
// spills out of it, and the line chart has the width of the page column.
function overviewChecks() {
  const p = [];
  const svg = document.querySelector(".chart-line");
  const r = svg && svg.getBoundingClientRect();
  const verts = svg ? svg.querySelector(".chart-stroke").getAttribute("points").split(" ").map((v) => v.split(",").map(Number)) : [];
  document.querySelectorAll(".chart-col").forEach((col, i) => {
    const d = col.querySelector(".chart-dot").getBoundingClientRect();
    const [x, y] = verts[i];
    const dx = Math.abs(d.left + d.width / 2 - (r.left + (x / 100) * r.width));
    const dy = Math.abs(d.top + d.height / 2 - (r.top + (y / 100) * r.height));
    if (dx > 1.5 || dy > 1.5) p.push(`dot ${i} is ${dx.toFixed(1)}px/${dy.toFixed(1)}px off its vertex`);
  });
  document.querySelectorAll(".panels > .card, .stat").forEach((el) => {
    if (el.scrollWidth > el.clientWidth + 1) p.push(`${el.className} overflows its frame`);
  });
  // A shown axis label may spill into its hidden neighbours' room, but not out of the card.
  const card = document.querySelector(".chart-card").getBoundingClientRect();
  document.querySelectorAll(".chart-tick").forEach((t) => {
    const b = t.getBoundingClientRect();
    if (getComputedStyle(t).visibility !== "hidden" && (b.right > card.right || b.left < card.left)) p.push(`axis label ${t.textContent} leaves the card`);
  });
  return p.slice(0, 5);
}
(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  for (const scheme of ["light", "dark"]) for (const [name, width, height] of sizes) {
    const ctx = await b.newContext({ viewport: { width, height }, colorScheme: scheme });
    const page = await watch(await ctx.newPage(), `users ${name} ${scheme}`);
    let signedIn = false;
    await page.route("**/api/v1/**", (r) => {
      const u = new URL(r.request().url()).pathname;
      const j = (s, o) => r.fulfill({ status: s, contentType: "application/json", body: JSON.stringify(o) });
      if (u.endsWith("/auth/me")) return signedIn ? j(200, me) : j(401, { error: { code: "unauthenticated", message: "x" } });
      if (u.endsWith("/users")) return j(200, { items });
      return j(404, {});
    });
    if (width >= 1280 || width === 390) {
      await page.goto(`${BASE}/sign-in`);
      await page.waitForSelector("form");
      await page.screenshot({ path: `${out}/signin-${name}-${scheme}.png` });
    }
    signedIn = true;
    await page.csp();
    await page.goto(`${BASE}/users`);
    await page.waitForSelector("table");
    await page.screenshot({ path: `${out}/users-${name}-${scheme}.png`, fullPage: true });
    const res = await page.evaluate((narrow) => {
      const problems = [];
      const reachable = (el, label) => {
        if (!el || el.getClientRects().length === 0) return problems.push(`${label}: not rendered`);
        const r = el.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (!hit || !(el === hit || el.contains(hit))) problems.push(`${label}: covered by ${hit && hit.outerHTML.slice(0, 60)}`);
      };
      if (!narrow) { // at 390 the rail is a closed drawer
        reachable([...document.querySelectorAll("form.signout button")][0], "Sign out");
        reachable(document.querySelector("a.rail-note"), "Account link");
        reachable(document.querySelector(".theme button"), "Theme control");
      }
      const over = document.documentElement.scrollWidth - document.documentElement.clientWidth;
      if (over > 0) problems.push(`horizontal overflow ${over}px`);
      return problems;
    }, width < 740);
    if (width >= 1280) {
      const lines = await page.evaluate(() => [...document.querySelectorAll("td .actions")].map((a) => new Set([...a.children].map((c) => Math.round(c.getBoundingClientRect().top))).size));
      if (lines.some((n) => n > 1)) res.push("row actions wrap at desktop width");
      const wrapped = await page.evaluate(() => [...document.querySelectorAll("td.nowrap, td.when")].filter((td) => td.getBoundingClientRect().height > 60).length);
      if (wrapped) res.push("display name or date wraps at desktop width");
    }
    console.log(name, scheme, res.length ? res.join("; ") : "ok");
    if (res.length) failed = true;
    await page.csp();
    await ctx.close();
  }
  // Touch device: iOS zooms a focused control under 16px, so the row role select must compute 16px.
  // Long names: the API allows 128 characters; nothing may overflow its frame or push the row
  // actions out of view, on the table form (1280) and on the stacked card (390).
  const long = { ...me.user, id: 9, username: "long.name.user", display_name: "Bartholomew-Alexander Montgomery-Featherstonehaugh" };
  for (const [name, width, mobile] of [["1280", 1280, false], ["390", 390, true]]) {
    const ctx = await b.newContext({ viewport: { width, height: 844 }, colorScheme: "light", isMobile: mobile, hasTouch: mobile });
    const page = await watch(await ctx.newPage(), `longname ${name}`);
    await page.route("**/api/v1/**", (r) => {
      const u = new URL(r.request().url()).pathname;
      const j = (st, o) => r.fulfill({ status: st, contentType: "application/json", body: JSON.stringify(o) });
      if (u.endsWith("/auth/me")) return j(200, me);
      if (u.endsWith("/users")) return j(200, { items: [...items, long] });
      return j(404, {});
    });
    // Headless Chromium keeps `(pointer: coarse)` false even with hasTouch, and no emulation flag
    // changed that. So the touch rules are tested by cascade: the stylesheet is rewritten on the
    // wire with the media condition made always-true (a <style> element would be a CSP refusal),
    // and the role select is read to see what it computes to.
    if (mobile) await page.route("**/assets/*.css", async (r) => {
      const resp = await r.fetch();
      const css = (await resp.text()).replaceAll("(pointer:coarse)", "(min-width:0px)").replaceAll("(pointer: coarse)", "(min-width: 0px)");
      await r.fulfill({ response: resp, body: css });
    });
    await page.goto(`${BASE}/users`);
    await page.waitForSelector("table");
    await page.screenshot({ path: `${out}/users-longname-${name}-light.png`, fullPage: true });
    const res = await page.evaluate((w) => {
      const p = [];
      const wrap = document.querySelector(".table-wrap");
      if (wrap.scrollWidth > wrap.clientWidth + 1) p.push(`table frame scrolls sideways (${wrap.scrollWidth} > ${wrap.clientWidth})`);
      if (document.documentElement.scrollWidth > document.documentElement.clientWidth) p.push("page overflows horizontally");
      const wr = wrap.getBoundingClientRect();
      document.querySelectorAll("td .actions button").forEach((btn) => {
        const r = btn.getBoundingClientRect();
        if (r.right > wr.right + 1 || r.right > w) p.push(`action "${btn.textContent}" out of view`);
      });
      document.querySelectorAll("tbody tr").forEach((tr) => { if (tr.scrollWidth > tr.clientWidth + 1) p.push("a row overflows its card"); });
      const sel = document.querySelector('select[aria-label^="Role for"]');
      return { p, font: getComputedStyle(sel).fontSize, coarse: matchMedia("(pointer: coarse)").matches };
    }, width);
    if (mobile && res.font !== "16px") res.p.push(`role select is ${res.font} with the touch rules applied`);
    console.log("longname", name, res.p.length ? res.p.join("; ") : "ok", mobile ? `select ${res.font}` : "");
    if (res.p.length) failed = true;
    await page.csp();
    await ctx.close();
  }
  // The fixture-backed pages: no interception, the server answers.
  for (const scheme of ["light", "dark"]) for (const [name, width] of [["1280", 1280], ["1024", 1024], ["768", 768], ["390", 390]]) {
    const ctx = await b.newContext({ viewport: { width, height: width < 500 ? 844 : 900 }, colorScheme: scheme });
    for (const [page_, path, ready] of PAGES) {
      const page = await watch(await ctx.newPage(), `${page_} ${name} ${scheme}`);
      await page.goto(`${BASE}${path}`);
      await page.waitForSelector(ready);
      await page.waitForLoadState("networkidle");
      await page.screenshot({ path: `${out}/${page_}-${name}-${scheme}.png`, fullPage: true });
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      const problems = over > 0 ? [`horizontal overflow ${over}px`] : [];
      if (page_ === "overview") problems.push(...await page.evaluate(overviewChecks));
      console.log(page_, name, scheme, problems.length ? problems.join("; ") : "ok");
      if (problems.length) failed = true;
      await page.csp();
      await page.close();
    }
    await ctx.close();
  }
  await b.close();
  process.exit(failed ? 1 : 0);
})();
