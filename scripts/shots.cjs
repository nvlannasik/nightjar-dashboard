// Screenshots and a layout check, under the CSP that ships. Not part of CI (needs a browser).
//   npm run build && node scripts/serve-dist.mjs &
//   PW=<path to playwright module> CHROME=<chrome binary> node scripts/shots.cjs <outdir>
// serve-dist.mjs sends nginx's own security headers and answers /api/v1 from the fixtures
// (ROLE=read_only|developer|admin picks who /auth/me says you are). Exits non-zero on any console
// error, page error or CSP refusal, on horizontal overflow, and when a control the user must
// reach is covered by another element (elementFromPoint), at any width.
// A page added to PAGES is shot at four widths in both schemes and held to the same checks.
// Four checks of behaviour at the end (the drawer, an hour offline, Back after ten minutes, a hash
// link under the bar) move the page's own clock with the browser's clock control (page.clock) and
// never wait. They fail on the faults of e0c44ed. To run only those: ONLY=behaviour as well:
//   ONLY=behaviour PW=... CHROME=... node scripts/shots.cjs <outdir>
// BASE=http://host:port points the run at another server (the default is localhost:4173).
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
const PAGES = [["overview", "/", "table tbody tr"], ["account", "/account", "form.card"],
  ["incidents", "/incidents", "table tbody tr"], ["incidents-filtered", "/incidents?severity=critical&verdict=worse", "table tbody tr"],
  // The incident page: the full fixture (ready when the harness, its last panel, has rows) and the TS-agent row (id 106).
  ["incident", "/incidents/112", "#harness tbody tr"], ["incident-empty", "/incidents/106", ".lifecycle"],
  // The postmortem list, the draft (ready when its markdown has drawn) and the digests (a day's card).
  ["postmortems", "/postmortems", "table tbody tr"], ["postmortem", "/incidents/112/postmortem", ".pm-doc .md"],
  ["digests", "/digests", "details.digest-day"]];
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
  document.querySelectorAll(".panels > .card, .chart-card, .stat").forEach((el) => {
    if (el.scrollWidth > el.clientWidth + 1) p.push(`${el.className} overflows its frame`);
  });
  // A date stands under its own point: the TEXT is measured (a Range), not its grid cell, which
  // is under the point even when a wide label has overflowed to the right of it. Allowed: a
  // quarter of a column (the axis has a gap the plot has not).
  const cols = [...document.querySelectorAll(".chart-col")];
  const colW = cols.length ? cols[0].getBoundingClientRect().width : 0;
  document.querySelectorAll(".chart-tick").forEach((t, i) => {
    if (getComputedStyle(t).visibility === "hidden") return;
    const rg = document.createRange(); rg.selectNodeContents(t);
    const b = rg.getBoundingClientRect();
    const d = cols[i].querySelector(".chart-dot").getBoundingClientRect();
    const off = Math.abs(b.left + b.width / 2 - (d.left + d.width / 2));
    if (off > colW / 4) p.push(`date ${t.textContent} is ${(off / colW).toFixed(1)} columns from its point`);
  });
  return p.slice(0, 5);
}
// The incident list: every control a reader must hit is 24px or more each way (WCAG 2.5.8) and not
// covered by another element, the table's own frame does not scroll sideways, and the phone form
// shows the cards. Pager arrows and the chip's x are the smallest of them.
function listChecks() {
  const p = [];
  document.querySelectorAll(".pages a, .chips a, form.filters button, form.filters input, form.filters select, form.filters a, .seg a, .pager-count").forEach((el) => {
    el.scrollIntoView({ block: "center" }); // elementFromPoint sees only what is in the viewport
    const r = el.getBoundingClientRect();
    if (!el.classList.contains("pager-count") && (r.width < 24 || r.height < 24)) p.push(`${el.className || el.tagName} ${r.width.toFixed(0)}x${r.height.toFixed(0)} is under 24px`);
    if (el.matches("form.filters *, .pages a")) {
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (!hit || !(el === hit || el.contains(hit))) p.push(`${el.name || el.textContent} is covered`);
    }
  });
  const wrap = document.querySelector(".table-wrap");
  if (wrap && wrap.scrollWidth > wrap.clientWidth + 1) p.push(`table frame scrolls sideways (${wrap.scrollWidth} > ${wrap.clientWidth})`);
  const card = document.querySelector(".card.flush");
  if (card && card.scrollWidth > card.clientWidth + 1) p.push("the list card overflows its frame");
  return p.slice(0, 6);
}
// The incident page: the lifecycle fits its frame, the facts and the table of contents sit BESIDE
// the analysis exactly where the table of contents is shown (and above it where it is not), no
// table scrolls sideways in its frame, and every entry of the contents is a target of 24px or more.
function incidentChecks() {
  const p = [];
  const side = document.querySelector(".detail-side"), main = document.querySelector(".detail-main");
  const toc = document.querySelector(".toc");
  const beside = side.getBoundingClientRect().left >= main.getBoundingClientRect().right - 1;
  const shown = getComputedStyle(toc).display !== "none";
  if (beside !== shown) p.push(`the contents are ${shown ? "shown" : "hidden"} but the facts are ${beside ? "beside" : "above"} the analysis`);
  if (!beside && side.getBoundingClientRect().bottom > main.getBoundingClientRect().top + 1) p.push("the facts overlap the analysis");
  const lc = document.querySelector(".lifecycle");
  if (lc.scrollWidth > lc.clientWidth + 1) p.push("the lifecycle overflows its frame");
  document.querySelectorAll(".table-wrap").forEach((w, i) => {
    if (w.scrollWidth > w.clientWidth + 1) p.push(`table ${i} scrolls sideways (${w.scrollWidth} > ${w.clientWidth})`);
  });
  document.querySelectorAll(".card, .stat").forEach((el) => {
    if (el.scrollWidth > el.clientWidth + 1) p.push(`${el.className} overflows its frame`);
  });
  if (shown) document.querySelectorAll(".toc a").forEach((a) => {
    const r = a.getBoundingClientRect();
    if (r.height < 24) p.push(`contents entry ${a.textContent} is ${r.height.toFixed(0)}px tall`);
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (hit && !a.contains(hit)) p.push(`contents entry ${a.textContent} is covered`);
  });
  // No two blocks of the page touch: a margin reset once put the title row flush on the lifecycle.
  const kids = [...document.querySelector("main").children].filter((e) => e.getClientRects().length);
  kids.slice(1).forEach((e, i) => {
    const gap = e.getBoundingClientRect().top - kids[i].getBoundingClientRect().bottom;
    if (gap < 1) p.push(`${kids[i].className || kids[i].tagName} touches ${e.className || e.tagName} (${gap.toFixed(0)}px)`);
  });
  document.querySelectorAll(".page-actions a").forEach((a) => { if (a.getBoundingClientRect().height < 24) p.push(`action ${a.textContent} is under 24px`); });
  return p.slice(0, 6);
}
// The postmortem list and draft, and the digests: no table scrolls sideways in its frame, the
// actions and the folded days are targets of 24px or more, and a folded day's summary is inside its card.
function monitorChecks() {
  const p = [];
  document.querySelectorAll(".table-wrap").forEach((w, i) => {
    if (w.scrollWidth > w.clientWidth + 1) p.push(`table ${i} scrolls sideways (${w.scrollWidth} > ${w.clientWidth})`);
  });
  document.querySelectorAll(".card").forEach((el) => {
    if (el.scrollWidth > el.clientWidth + 1) p.push(`${el.className} overflows its frame`);
  });
  document.querySelectorAll(".page-actions a, .page-actions button, details.digest-day > summary").forEach((a) => {
    const r = a.getBoundingClientRect();
    if (r.height < 24) p.push(`${a.textContent.slice(0, 20)} is ${r.height.toFixed(0)}px tall`);
    a.scrollIntoView({ block: "center" });
    const r2 = a.getBoundingClientRect();
    const hit = document.elementFromPoint(r2.left + r2.width / 2, r2.top + r2.height / 2);
    if (!hit || !a.contains(hit)) p.push(`${a.textContent.slice(0, 20)} is covered`);
  });
  // The row's actions are one family: a native <button> once drew square beside two rounded links.
  const acts = [...document.querySelectorAll(".page-actions > *")].map((a) => { const c = getComputedStyle(a); return [a.textContent.slice(0, 12), a.getBoundingClientRect().height, c.borderTopLeftRadius, c.borderTopWidth, c.appearance]; });
  if (acts.length > 1 && (new Set(acts.map((a) => a[1])).size > 1 || new Set(acts.map((a) => a[2])).size > 1 || new Set(acts.map((a) => a[3])).size > 1 || new Set(acts.map((a) => a[4])).size > 1)) p.push(`the actions differ: ${JSON.stringify(acts)}`);
  document.querySelectorAll("details.digest-day").forEach((d) => {
    const g = d.querySelector("summary .digest-gist");
    if (!g || g.getBoundingClientRect().right > d.getBoundingClientRect().right) p.push(`${d.id}: summary line is missing or outside its card`);
  });
  return p.slice(0, 6);
}
(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  if (process.env.ONLY !== "behaviour") await visual(b);
  await behaviour(b);
  await b.close();
  process.exit(failed ? 1 : 0);
})();

async function visual(b) {
  for (const scheme of ["light", "dark"]) for (const [name, width, height] of sizes) {
    const ctx = await b.newContext({ viewport: { width, height }, colorScheme: scheme });
    const page = await watch(await ctx.newPage(), `users ${name} ${scheme}`);
    let signedIn = false;
    await page.route("**/api/v1/**", (r) => {
      const u = new URL(r.request().url()).pathname;
      const j = (s, o) => r.fulfill({ status: s, contentType: "application/json", body: JSON.stringify(o) });
      if (u.endsWith("/auth/me")) return signedIn ? j(200, me) : j(401, { error: { code: "unauthenticated", message: "x" } });
      if (u.endsWith("/incidents/open-count")) return j(200, { count: 3, capped: false });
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
      if (u.endsWith("/incidents/open-count")) return j(200, { count: 3, capped: false });
      if (u.endsWith("/users")) return j(200, { items: [...items, long] });
      return j(404, {});
    });
    // Headless Chromium keeps `(pointer: coarse)` false even with hasTouch, and no emulation flag
    // changed that. So the touch rules are tested by cascade: the stylesheet is rewritten on the
    // wire with the media condition made always-true (a <style> element would be a second moving part),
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
      if (page_.startsWith("incidents")) problems.push(...await page.evaluate(listChecks));
      if (page_.startsWith("incident") && !page_.startsWith("incidents")) {
        problems.push(...await page.evaluate(incidentChecks));
        // Following "On this page" moves the scroll, not the address, and not to the top.
        if (page_ === "incident" && await page.evaluate(() => getComputedStyle(document.querySelector(".toc")).display !== "none")) {
          await page.click('.toc a[href="/incidents/112#remediation"]');
          await page.waitForFunction(() => location.hash === "#remediation", null, { timeout: 5000 }).catch(() => {});
          await page.waitForTimeout(300);
          const after = await page.evaluate(() => [location.pathname + location.search + location.hash, scrollY]);
          if (after[0] !== "/incidents/112#remediation") problems.push(`the contents link left the address at ${after[0]}`);
          if (after[1] <= 0) problems.push("the contents link scrolled nowhere");
        }
      }
      if (["postmortems", "postmortem", "digests"].includes(page_)) problems.push(...await page.evaluate(monitorChecks));
      console.log(page_, name, scheme, problems.length ? problems.join("; ") : "ok");
      if (problems.length) failed = true;
      await page.csp();
      await page.close();
    }
    await ctx.close();
  }
  // The contents write addresses the page can open: a hash opened or reloaded lands on its panel,
  // Back steps through the entries and then out to the list.
  {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: "light" });
    const page = await watch(await ctx.newPage(), "incident contents history");
    const bad = [];
    const at = (h) => page.waitForFunction((x) => location.pathname + location.hash === x, h, { timeout: 5000 }).catch(() => bad.push(`address is not ${h}`));
    const y = () => page.evaluate(() => scrollY);
    await page.goto(`${BASE}/incidents`);
    await page.waitForSelector("table tbody tr");
    await page.click('table a[href="/incidents/112"]');
    await page.waitForSelector(".toc");
    await page.click('.toc a[href="/incidents/112#remediation"]'); await at("/incidents/112#remediation");
    await page.click('.toc a[href="/incidents/112#feedback"]'); await at("/incidents/112#feedback");
    if (await y() <= 0) bad.push("an entry did not scroll");
    await page.goBack(); await at("/incidents/112#remediation");
    await page.waitForTimeout(300);
    if (await y() <= 0) bad.push("Back to an entry lost its place");
    await page.goBack(); await at("/incidents/112");
    await page.goBack(); await at("/incidents");
    // A hash that cannot be decoded is no reason to lose the page.
    for (const bad_ of ["#%", "#%E0%A4%A"]) {
      await page.goto(`${BASE}/incidents/112${bad_}`);
      await page.waitForSelector("#harness tbody tr", { timeout: 8000 }).catch(() => bad.push(`${bad_} lost the page`));
      if (await page.evaluate(() => document.body.textContent.includes("could not be drawn"))) bad.push(`${bad_} shows the error page`);
    }
    for (const how of ["open", "reload"]) {
      if (how === "open") await page.goto(`${BASE}/incidents/112#remediation`); else await page.reload();
      await page.waitForSelector("#harness tbody tr");
      await page.waitForTimeout(400);
      if (await y() <= 0) bad.push(`a hash ${how === "open" ? "opened" : "reloaded"} stays at the top`);
    }
    console.log("incident contents history", bad.length ? bad.join("; ") : "ok");
    if (bad.length) failed = true;
    await page.csp();
    await ctx.close();
  }
  // The draft's download runs under the shipped CSP: a Blob URL click must save postmortem-112.md
  // with the draft's own text, and a hash on /digests must open (and land on) the day it names.
  {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: "light", acceptDownloads: true });
    const page = await watch(await ctx.newPage(), "postmortem download");
    const bad = [];
    await page.goto(`${BASE}/incidents/112/postmortem`);
    await page.waitForSelector(".pm-doc .md");
    const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 5000 }).catch(() => null), page.click("text=Download Markdown")]);
    if (!dl) bad.push("no download started");
    else {
      if (dl.suggestedFilename() !== "postmortem-112.md") bad.push(`saved as ${dl.suggestedFilename()}`);
      const text = require("fs").readFileSync(await dl.path(), "utf8");
      const want = (await (await fetch(`${BASE}/api/v1/incidents/112/postmortem`)).json()).markdown;
      if (text !== want) bad.push("the file is not the draft's markdown");
    }
    await page.csp();
    await page.goto(`${BASE}/digests#digest-2026-12-20`);
    await page.waitForSelector("details.digest-day");
    await page.waitForTimeout(400);
    const st = await page.evaluate(() => [document.getElementById("digest-2026-12-20")?.open, document.getElementById("digest-2026-12-21")?.open, scrollY]);
    if (!st[0]) bad.push("the day named by the hash is not open");
    if (st[1]) bad.push("another folded day opened");
    console.log("postmortem download and digest hash", bad.length ? bad.join("; ") : "ok");
    if (bad.length) failed = true;
    await page.csp();
    await ctx.close();
  }
  // 900px: between the table forms (the tables stack at 56rem of page here, 46rem in the TS dashboard).
  for (const scheme of ["light", "dark"]) {
    const ctx = await b.newContext({ viewport: { width: 900, height: 900 }, colorScheme: scheme });
    const page = await watch(await ctx.newPage(), `incident 900 ${scheme}`);
    await page.goto(`${BASE}/incidents/112`);
    await page.waitForSelector("#harness tbody tr");
    await page.waitForLoadState("networkidle");
    await page.screenshot({ path: `${out}/incident-900-${scheme}.png`, fullPage: true });
    const problems = await page.evaluate(incidentChecks);
    console.log("incident 900", scheme, problems.length ? problems.join("; ") : "ok");
    if (problems.length) failed = true;
    await page.csp();
    await ctx.close();
  }
  // The Overview's other states, answered by interception over the fixtures: an empty window, a
  // failed /incidents, a stale refetch, and a model id that is one unbreakable token. The list's follow.
  const fixture = async (path) => (await (await fetch(`${BASE}/api/v1${path}`)).json());
  const base = await fixture("/overview");
  const empty = { ...base, total: 0, resolved: 0, mttr_ms: null, series: [], severity: [], recurring: [],
    verdicts: { recovered: 0, unchanged: 0, worse: 0, inconclusive: 0, pending: 0 }, remediations: { succeeded: 0, failed: 0 }, feedback: { total: 0, resolved: 0 },
    tokens: { calls: 0, input: 0, output: 0, cache_read: 0, cache_creation: 0, by_backend: [] }, previous: { total: 0, open: 0, mttr_ms: null, feedback_total: 0 } };
  const longModel = { ...base, tokens: { ...base.tokens, by_backend: base.tokens.by_backend.map((l, i) => (i ? l : { ...l, model: "large3_next_80b_a3b_instruct_awq_4bit" })) } };
  // A function in the page: an empty state with a frame of its own, inside a card, is a card in a card.
  const unframed = () => [...document.querySelectorAll(".card > .empty, .card > [role=alert] > .empty")]
    .filter((e) => getComputedStyle(e).borderLeftWidth !== "0px" || getComputedStyle(e).boxShadow !== "none").length;
  // [name, interception, ready selector, an action before the check, the in-page check]
  const STATES = [
    ["empty", async (page) => { await page.route("**/api/v1/overview*", (r) => r.fulfill({ json: empty })); }, "text=No LLM calls recorded", null,
      (unframed) => (unframed() ? ["an empty state is a frame inside its card"] : [])],
    ["recent503", async (page) => { await page.route((u) => u.pathname === "/api/v1/incidents", (r) => r.fulfill({ status: 503, json: { error: { code: "unavailable", message: "x" } } })); }, ".card.flush [role=alert]", null,
      (unframed) => {
        const card = document.querySelector(".card.flush").getBoundingClientRect();
        const e = document.querySelector(".card.flush [role=alert] .empty strong").getBoundingClientRect();
        return [...(unframed() ? ["the failure is a frame inside the card"] : []), ...(e.left - card.left < 4 ? ["the failure touches the card's edge"] : [])];
      }],
    ["stale", async (page) => {
      let n = 0;
      await page.route("**/api/v1/overview*", (r) => (++n === 1 ? r.fulfill({ json: base }) : r.fulfill({ status: 503, json: { error: { code: "unavailable", message: "x" } } })));
    }, "table tbody tr", async (page) => { await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange"))); await page.waitForSelector("p.note"); }, () => []],
    ["longmodel", async (page) => { await page.route("**/api/v1/overview*", (r) => r.fulfill({ json: longModel })); }, "text=large3_next", null,
      () => {
        const wrap = [...document.querySelectorAll(".table-wrap")].pop();
        return wrap.scrollWidth > wrap.clientWidth + 1 ? [`token table scrolls sideways (${wrap.scrollWidth} > ${wrap.clientWidth})`] : [];
      }],
  ];
  // The incident list's states. A pending read is held by interception, a failed one is a 503.
  const none = { items: [], total: 0, capped: false, has_more: false, clusters: ["dev", "stg"] };
  // A predicate, not a glob: in a glob `?` matches any one character, so "incidents?*" also catches
  // /incidents/open-count and answers it with a list.
  const isList = (u) => u.pathname === "/api/v1/incidents";
  const list = async (page, body, status = 200) => page.route(isList, (r) => r.fulfill({ status, json: body }));
  const LIST_STATES = [
    ["nothing", "/incidents?namespace=nope&verdict=worse", (page) => list(page, none), "text=No incidents match these filters.", null, () => []],
    ["page999", "/incidents?page=999", (page) => list(page, { ...none, total: 54 }), "text=Nothing on page 999.", null, () => []],
    ["failed", "/incidents?from=2026-12-20&to=2026-12-01", (page) => list(page, { error: { code: "unavailable", message: "x" } }, 503), ".card.flush [role=alert]", null,
      (unframed) => (unframed() ? ["the failure is a frame inside the card"] : [])],
    ["loading", "/incidents?severity=critical", async (page) => { await page.route(isList, (r) => setTimeout(() => r.continue().catch(() => {}), 4000)); }, "text=Loading…", null, () => []],
    ["stale", "/incidents", async (page) => {
      let n = 0;
      await page.route(isList, (r) => (++n === 1 ? r.continue() : r.fulfill({ status: 503, json: { error: { code: "unavailable", message: "x" } } })));
    }, "table tbody tr", async (page) => { await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange"))); await page.waitForSelector("p.note"); }, () => []],
    ["capped", "/incidents?page=2", async (page) => {
      const fx = await fixture("/incidents");
      await list(page, { ...fx, total: 5000, capped: true });
    }, "text=5,000+", null, () => []],
  ];
  for (const [pg, STATE_SET] of [["overview", STATES], ["incidents", LIST_STATES]]) for (const st of STATE_SET) for (const [w, scheme] of [[1280, "light"], [390, "light"], [390, "dark"]]) {
    // An overview state is [name, setup, ready, act, check] on "/"; a list state carries its path second.
    const [name, path, setup, ready, act, check] = pg === "overview" ? [st[0], "/", ...st.slice(1)] : st;
    const ctx = await b.newContext({ viewport: { width: w, height: w < 500 ? 844 : 900 }, colorScheme: scheme });
    // A 503 is the point of two of these, and the browser logs it as a console error.
    const page = await watch(await ctx.newPage(), `${pg} ${name} ${w} ${scheme}`);
    page.removeAllListeners("console");
    await setup(page);
    await page.goto(`${BASE}${path}`);
    await page.waitForSelector(ready);
    if (name !== "loading") await page.waitForLoadState("networkidle");
    if (act) await act(page);
    const problems = await page.evaluate(`(() => { const unframed = ${unframed}; return [...(${check})(unframed), ...(document.documentElement.scrollWidth > document.documentElement.clientWidth ? ["page overflows horizontally"] : [])]; })()`);
    await page.screenshot({ path: `${out}/${pg}-${name}-${w}-${scheme}.png`, fullPage: true });
    console.log(pg, name, w, scheme, problems.length ? problems.join("; ") : "ok");
    if (problems.length) failed = true;
    await page.csp();
    await ctx.close();
  }
}


// What the pages DO, not how they look. The browser's own clock moves time (page.clock): an hour
// offline and ten minutes away are a fastForward, and nothing here waits for them.
async function behaviour(b) {
  const check = async (name, scheme, width, height, fn) => {
    const ctx = await b.newContext({ viewport: { width, height }, colorScheme: scheme });
    const page = await watch(await ctx.newPage(), `${name} ${width}x${height} ${scheme}`);
    // Going offline is a failed fetch, which the browser logs as a console error: it is the point.
    page.removeAllListeners("console");
    const bad = [];
    try { await fn(page, ctx, bad); } catch (e) { bad.push(`threw: ${String(e.message).split("\n")[0]}`); }
    console.log(name, `${width}x${height}`, scheme, bad.length ? bad.join("; ") : "ok");
    if (bad.length) failed = true;
    await page.csp();
    await ctx.close();
  };
  // The drawer slides for .22s: read it once it has stopped.
  const burger = async (page) => { await page.click("label.nav-toggle"); await page.waitForTimeout(400); };
  const rail = async (page) => { await page.waitForTimeout(400); return page.evaluate(() => { const r = document.querySelector(".rail"); const b = r.getBoundingClientRect(), c = getComputedStyle(r); return c.visibility === "visible" && b.left >= 0 && b.right > 0; }); };
  for (const scheme of ["light", "dark"]) {
    // 1. The phone's drawer opens, closes, and closes when the destination is the page it is on.
    await check("drawer", scheme, 390, 844, async (page, _c, bad) => {
      await page.goto(`${BASE}/incidents?severity=critical`);
      await page.waitForSelector("table tbody tr");
      if (await rail(page)) bad.push("the drawer is open before it was asked");
      await burger(page);
      if (!(await rail(page))) bad.push("the burger did not open the drawer");
      await page.screenshot({ path: `${out}/drawer-open-390-${scheme}.png` });
      await burger(page);
      if (await rail(page)) bad.push("the burger did not close the drawer");
      await burger(page);
      await page.click('.rail nav a[href="/incidents"]'); // the path it is on, without the filter
      await page.waitForFunction(() => location.search === "");
      if (await rail(page)) bad.push("the drawer stayed open after a link to the path it is on");
      await burger(page);
      await page.click('.rail nav a[href="/postmortems"]');
      await page.waitForSelector("h1:has-text('Postmortems')");
      if (await rail(page)) bad.push("the drawer stayed open after a link to another page");
    });
    // 2. An hour offline: the page keeps its data under the note, and a page opened meanwhile says it could not load.
    await check("an hour offline", scheme, 1280, 800, async (page, ctx, bad) => {
      await page.clock.install();
      await page.goto(`${BASE}/incidents/112`);
      await page.waitForSelector("#harness tbody tr");
      await ctx.setOffline(true);
      await page.clock.fastForward("01:00:00");
      await page.waitForSelector("p.note:has-text('Could not refresh')", { timeout: 5000 }).catch(() => bad.push("an open page shows no 'Could not refresh' note after an hour offline"));
      if (await page.locator("#harness tbody tr").count() === 0) bad.push("the open page lost its data");
      await page.click('.rail nav a[href="/postmortems"]');
      await page.waitForSelector("text=Could not load this.", { timeout: 5000 }).catch(() => bad.push("a page opened offline does not say it could not load"));
      if (await page.locator("text=Loading…").count()) bad.push("'Loading…' is still on the page");
      await page.screenshot({ path: `${out}/offline-${scheme}.png` });
      // Back online, it comes back by itself within the minute the failed read waits.
      await ctx.setOffline(false);
      await page.clock.fastForward("01:00");
      await page.waitForSelector("table tbody tr", { timeout: 5000 }).catch(() => bad.push("a page that failed does not come back by itself"));
    });
    // 3. Back after ten minutes on another page lands where the reader was.
    await check("back after ten minutes", scheme, 390, 844, async (page, _c, bad) => {
      await page.clock.install();
      await page.goto(`${BASE}/incidents/112`);
      await page.waitForSelector("#harness tbody tr");
      await page.evaluate(() => scrollTo(0, 2000));
      const was = await page.evaluate(() => scrollY);
      if (was < 1000) bad.push(`the page is too short to test (${was}px)`);
      await page.evaluate(() => document.querySelector('a[href="/postmortems"]').click());
      await page.waitForSelector("h1:has-text('Postmortems')");
      await page.clock.fastForward("10:00");
      await page.goBack();
      await page.waitForSelector("#harness tbody tr", { timeout: 5000 }).catch(() => bad.push("Back did not bring the incident page back whole"));
      await page.waitForTimeout(500);
      const now = await page.evaluate(() => scrollY);
      if (Math.abs(now - was) > 40) bad.push(`Back landed at ${now}px, the reader was at ${was}px`);
    });
    // 4. A link to a panel lands below the bar, not under it.
    await check("hash link under the bar", scheme, 390, 844, async (page, _c, bad) => {
      await page.goto(`${BASE}/incidents/112#remediation`);
      await page.waitForSelector("#harness tbody tr");
      await page.waitForTimeout(500);
      const r = await page.evaluate(() => ({ top: document.getElementById("remediation").getBoundingClientRect().top, bar: document.querySelector(".topbar").getBoundingClientRect().bottom }));
      if (r.top < r.bar) bad.push(`the panel starts at ${r.top.toFixed(0)}px, under the bar that ends at ${r.bar.toFixed(0)}px`);
    });
  }
}
