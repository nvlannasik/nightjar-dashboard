// What every part of the browser run shares: the failure flag, the watcher for console and CSP faults, the servers, and the
// checks that hold on every page (nothing wider than the window, every control reachable).
const { spawn } = require("node:child_process");
const { join } = require("node:path");

const run = { failed: false, out: "", base: process.env.BASE || "" };
const fail = () => { run.failed = true; };

// Fails the run on a console error, a page error or a CSP violation (the violation EVENTS are recorded as well: a
// refusal is not always a console message). A navigation throws the recorded violations away, so call `await page.csp()`
// before a second goto on the same page. `expected` lets a state that is made to fail (a 503) say what it logs.
async function watch(page, tag, expected = () => false) {
  const bad = (what) => { console.log(`FAIL ${tag}: ${what}`); fail(); };
  // The 401 of /auth/me before sign-in is the one answer here that is expected to be an error.
  page.on("console", (m) => m.type() === "error" && !/status of 401/.test(m.text()) && !expected(m.text()) && bad(`console: ${m.text()}`));
  page.on("pageerror", (e) => bad(`page error: ${e.message}`));
  await page.addInitScript(() => window.addEventListener("securitypolicyviolation", (e) => {
    (window.__csp ||= []).push(`${e.violatedDirective} ${e.blockedURI}`);
  }));
  page.csp = async () => { const v = await page.evaluate(() => window.__csp || []).catch(() => []); v.forEach((x) => bad(`CSP violation: ${x}`)); };
  return page;
}

// A server of dist/ with the fixtures in one of the Overview's states (OVERVIEW=drawn|real|empty), on a port of its own.
function serve(state, port) {
  const root = join(__dirname, "..", "..");
  const child = spawn(process.execPath, [join(root, "scripts/serve-dist.mjs")], { env: { ...process.env, OVERVIEW: state, PORT: String(port) }, stdio: ["ignore", "pipe", "inherit"] });
  return new Promise((resolve, reject) => {
    child.on("exit", (c) => reject(new Error(`serve-dist exited with ${c}`)));
    child.stdout.on("data", (d) => /dist on/.test(String(d)) && resolve({ base: `http://localhost:${port}`, stop: () => child.kill() }));
  });
}

// In the page: every element must lie inside the window ("no element wider than the window"). Only what stands in a
// scroller (an ancestor whose overflow-x is auto or scroll) may reach past it. An ancestor that clips (the sheet and
// the page do, overflow-x: clip) hides what is wider, it does not excuse it: that is reported too.
// By design: the end dot of a spark line is drawn half outside its box (`.nj-spark > i`, right: -3.5px).
function wider() {
  const W = document.documentElement.clientWidth;
  const bad = [];
  for (const el of document.body.querySelectorAll("*")) {
    if (el.closest(".nj-sr, .nj-skip, svg") || el.matches(".nj-spark > i")) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || (r.right <= W + 1 && r.left >= -1)) continue;
    let p = el.parentElement, scrolls = false;
    for (; p && p !== document.body; p = p.parentElement) if (/^(auto|scroll)$/.test(getComputedStyle(p).overflowX)) { scrolls = true; break; }
    if (!scrolls) bad.push(`${el.tagName.toLowerCase()}.${String(el.className).split(" ")[0]} runs from ${Math.round(r.left)} to ${Math.round(r.right)} of ${W}`);
  }
  const over = document.documentElement.scrollWidth - W;
  return [...(over > 0 ? [`the page scrolls sideways by ${over}px`] : []), ...bad.slice(0, 4)];
}

// In the page: a control is 24px or more each way (WCAG 2.5.8) and no other element covers it. A dialog or a menu that is open covers the rest, so it is asked for only on a page at rest.
function controls() {
  const p = [];
  const sel = ".nj-btn, .nj-iconbtn, .nj-chip, .nj-seg > *, .nj-tabs a, .nj-nav a, .nj-find, .nj-input, select";
  document.querySelectorAll(sel).forEach((el) => {
    if (!el.getClientRects().length || el.closest(".nj-sr")) return;
    el.scrollIntoView({ block: "center" }); // elementFromPoint sees only what is in the viewport
    const r = el.getBoundingClientRect();
    const name = el.getAttribute("aria-label") || el.textContent.trim().slice(0, 24) || el.className;
    if (r.width < 24 || r.height < 24) p.push(`${name} is ${r.width.toFixed(0)}x${r.height.toFixed(0)}`);
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (!hit || !(el === hit || el.contains(hit) || hit.contains(el))) p.push(`${name} is covered by ${hit && String(hit.className).slice(0, 30)}`);
  });
  scrollTo(0, 0);
  return p.slice(0, 5);
}

// In the page: no block of the page's own is cut off at its frame, and no scroller scrolls sideways where it should not.
function frames() {
  const p = [];
  document.querySelectorAll(".nj-block, .nj-panel, .nj-stale, .nj-way, .nj-scene").forEach((el) => {
    if (el.scrollWidth > el.clientWidth + 1) p.push(`${String(el.className).split(" ")[0]} spills out of its frame (${el.scrollWidth} > ${el.clientWidth})`);
  });
  document.querySelectorAll(".nj-scroll").forEach((el, i) => {
    if (el.scrollWidth > el.clientWidth + 1) p.push(`table ${i} scrolls sideways (${el.scrollWidth} > ${el.clientWidth})`);
  });
  return p.slice(0, 5);
}

module.exports = { run, fail, watch, serve, wider, controls, frames };
