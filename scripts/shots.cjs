// Screenshots, layout checks and checks of behaviour, under the CSP that ships. Not part of CI (needs a browser).
//   npm run build
//   PW=<path to the playwright module> CHROME=<chrome binary> node scripts/shots.cjs <outdir>
// It starts scripts/serve-dist.mjs itself, once for each state of the Overview that a page differs by (drawn, real,
// empty), on ports 4310 and up, and stops them at the end. serve-dist answers /api/v1 from src/test/fixtures.ts and sends
// nginx's own security headers. BASE=http://host:port uses a server you run yourself instead (one state, the one it has).
// It exits non-zero on any console error, page error or CSP refusal, on an element wider than the window (390, 820,
// 1440 and 1920 px, both schemes), on a control under 24px or covered, and on a behaviour that failed. The images go to
// <outdir> and are not committed.
// It also runs axe-core (WCAG 2.0 A and AA, 2.1 AA) on every page and every dialog, light and dark, at 390 and 1440, and fails on a violation.
// ONLY=states runs the sign-in page and the long-name states alone; ONLY=behaviour runs the checks of behaviour alone; ONLY=pages the pages alone; ONLY=axe axe alone; ONLY=maps the map's own checks.
const { chromium } = require(process.env.PW || "playwright");
const { run, serve } = require("./shots/lib.cjs");
const { pages, signIn } = require("./shots/pages.cjs");
const { states } = require("./shots/states.cjs");
const { behaviour } = require("./shots/behaviour.cjs");
const { keyboard } = require("./shots/keyboard.cjs");
const { axeRun } = require("./shots/axe.cjs");
const { maps } = require("./shots/maps.cjs");

run.out = process.argv[2];
if (!run.out) throw new Error("usage: node scripts/shots.cjs <outdir>");

(async () => {
  const states_ = ["drawn", "real", "empty", "twelve", "left"];
  const servers = {};
  const stops = [];
  if (run.base) states_.forEach((s) => { servers[s] = run.base; });
  else for (const [i, s] of states_.entries()) { const x = await serve(s, 4310 + i); servers[s] = x.base; stops.push(x.stop); }
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  try {
    const only = process.env.ONLY;
    if (!only || only === "pages") { await pages(b, servers); if (!process.env.PAGES_ONLY) { await signIn(b, servers.drawn); await states(b, servers); } }
    if (only === "states") { await signIn(b, servers.drawn); await states(b, servers); }
    if (!only || only === "axe") await axeRun(b, servers);
    if (only === "maps") await maps(b, servers.drawn);
    if (!only || only === "behaviour") { await keyboard(b, servers.drawn); await behaviour(b, servers.drawn); await maps(b, servers.drawn); }
  } finally {
    await b.close();
    stops.forEach((s) => s());
  }
  process.exit(run.failed ? 1 : 0);
})();
