// Screenshots and a layout check against a mocked API. Not part of CI (needs a browser).
//   PW=<path to playwright module> CHROME=<chrome binary> node scripts/shots.cjs <outdir>
// with `npx vite preview --port 4173` running on a fresh build. Exits non-zero if a control
// the user must reach is covered by another element (elementFromPoint), at any width.
const { chromium } = require(process.env.PW || "playwright");
const out = process.argv[2];
const me = { user: { id: 1, username: "alice", display_name: "Alice Admin", email: null, role: "admin", disabled: false, created_at: "2026-12-01T00:00:00Z", last_login_at: "2026-12-21T01:00:00Z" }, csrf_token: "t" };
const items = [me.user,
  { ...me.user, id: 2, username: "bob", display_name: "Bob Builder", role: "developer", last_login_at: "2026-12-19T09:30:00Z" },
  { ...me.user, id: 3, username: "carol", display_name: "", role: "read_only", disabled: true, last_login_at: null }];
const sizes = [["desktop", 1280, 800], ["390", 390, 844], ["800", 800, 900], ["950", 950, 900], ["740", 740, 900]];
let failed = false;
(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  for (const scheme of ["light", "dark"]) for (const [name, width, height] of sizes) {
    const ctx = await b.newContext({ viewport: { width, height }, colorScheme: scheme });
    const page = await ctx.newPage();
    let signedIn = false;
    await page.route("**/api/v1/**", (r) => {
      const u = new URL(r.request().url()).pathname;
      const j = (s, o) => r.fulfill({ status: s, contentType: "application/json", body: JSON.stringify(o) });
      if (u.endsWith("/auth/me")) return signedIn ? j(200, me) : j(401, { error: { code: "unauthenticated", message: "x" } });
      if (u.endsWith("/users")) return j(200, { items });
      return j(404, {});
    });
    if (width >= 1280 || width === 390) {
      await page.goto("http://localhost:4173/sign-in");
      await page.waitForSelector("form");
      await page.screenshot({ path: `${out}/signin-${name}-${scheme}.png` });
    }
    signedIn = true;
    await page.goto("http://localhost:4173/users");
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
    await ctx.close();
  }
  // Touch device: iOS zooms a focused control under 16px, so the row role select must compute 16px.
  // Long names: the API allows 128 characters; nothing may overflow its frame or push the row
  // actions out of view, on the table form (1280) and on the stacked card (390).
  const long = { ...me.user, id: 9, username: "long.name.user", display_name: "Bartholomew-Alexander Montgomery-Featherstonehaugh" };
  for (const [name, width, mobile] of [["1280", 1280, false], ["390", 390, true]]) {
    const ctx = await b.newContext({ viewport: { width, height: 844 }, colorScheme: "light", isMobile: mobile, hasTouch: mobile });
    const page = await ctx.newPage();
    await page.route("**/api/v1/**", (r) => {
      const u = new URL(r.request().url()).pathname;
      const j = (st, o) => r.fulfill({ status: st, contentType: "application/json", body: JSON.stringify(o) });
      if (u.endsWith("/auth/me")) return j(200, me);
      if (u.endsWith("/users")) return j(200, { items: [...items, long] });
      return j(404, {});
    });
    await page.goto("http://localhost:4173/users");
    await page.waitForSelector("table");
    await page.screenshot({ path: `${out}/users-longname-${name}-light.png`, fullPage: true });
    // Headless Chromium keeps `(pointer: coarse)` false even with hasTouch, and no emulation flag
    // changed that. So the touch rules are tested by cascade: re-serve the stylesheet with the
    // media condition made always-true, and read what the role select computes to.
    if (mobile) await page.evaluate(async () => {
      const link = document.querySelector('link[rel="stylesheet"]');
      const css = (await (await fetch(link.href)).text()).replaceAll("(pointer:coarse)", "(min-width:0px)").replaceAll("(pointer: coarse)", "(min-width: 0px)");
      const st = document.createElement("style"); st.textContent = css; link.replaceWith(st);
    });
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
    await ctx.close();
  }
  await b.close();
  process.exit(failed ? 1 : 0);
})();
