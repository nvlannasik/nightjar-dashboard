// Every page, in both schemes at 390, 820, 1440 and 1920, held to the checks of lib.cjs and to its own.
const { run, fail, watch, wider, controls, frames } = require("./lib.cjs");

const WIDTHS = (process.env.PAGES_WIDTHS || "390,820,1440,1920").split(",").map(Number);
// PAGES_ONLY=<regex> runs the pages whose name matches (a small machine, one part of the app).
const ONLY = process.env.PAGES_ONLY ? new RegExp(process.env.PAGES_ONLY) : null;
// [name, path, the Overview's state or "", extra check]
const ALL = [
  ["overview", "/", "drawn"], ["overview-real", "/", "real"], ["overview-empty", "/", "empty"],
  ["incidents", "/incidents"], ["incidents-filtered", "/incidents?severity=critical&verdict=worse"],
  ["incident", "/incidents/112"], ["incident-bare", "/incidents/106"], ["incident-long", "/incidents/303"],
  ["postmortems", "/postmortems"], ["postmortem", "/incidents/112/postmortem"], ["digests", "/digests"],
  ["hosts", "/nodes"], ["hosts-real", "/nodes", "real"], ["hosts-empty", "/nodes", "empty"], ["hosts-long", "/nodes", "twelve"],
  ["hosts-machines", "/nodes?group=standalone"], ["hosts-down", "/nodes?group=stg"],
  ["cluster", "/nodes/c/dev"], ["cluster-real", "/nodes/c/dev", "real"], ["cluster-down", "/nodes/c/stg"], ["cluster-long", `/nodes/c/a-cluster-of-sixty-characters-${"y".repeat(30)}`, "twelve"],
  ["host", "/nodes/h/node-b"], ["host-standalone", "/nodes/h/vm-backup"], ["host-silent", "/nodes/h/node-e"], ["host-old", "/nodes/h/vm-build"], ["host-real", "/nodes/h/node-a", "real"],
  ["host-long", `/nodes/h/a-host-named-by-someone-who-likes-long-names-${"x".repeat(75)}`, "twelve"],
  ["host-missing", "/nodes/h/nope"], ["cluster-missing", "/nodes/c/nope"],
  ["topology", "/topology"], ["topology-chosen", "/topology?node=backend%3Aheavy-a&family=k8s"], ["topology-real", "/topology", "real"], ["topology-unread", "/topology", "empty"], ["topology-long", "/topology?node=out-2", "twelve"],
  ["kube", "/cluster"], ["kube-monitoring", "/cluster?ns=monitoring"], ["kube-sandbox", "/cluster?ns=sandbox"], ["kube-down", "/cluster?cluster=stg"], ["kube-missing", "/cluster?cluster=nope"],
  ["kube-real", "/cluster?ns=batch", "real"], ["kube-empty", "/cluster", "empty"],
  ["kube-long", "/cluster?ns=a-namespace-of-exactly-sixty-three-characters-0123456789-abcdefghij", "twelve"],
  ["memory", "/memory"], ["memory-filtered", "/memory?namespace=shop"], ["memory-nothing", "/memory?alertname=Nope"], ["memory-empty", "/memory", "empty"], ["memory-long", "/memory", "twelve"],
  ["memory-key", "/memory/alert?name=HighErrorRate&ns=shop"], ["memory-key-answers", "/memory/alert?name=HighErrorRate&ns=shop", "left"], ["memory-key-empty", "/memory/alert?name=Watchdog"], ["memory-key-long", "/memory/alert?name=x&ns=y", "twelve"], ["memory-key-bad", "/memory/alert"],
  ["threads", "/memory/threads"], ["threads-empty", "/memory/threads", "empty"], ["threads-long", "/memory/threads", "twelve"],
  ["thread", "/memory/threads/1797920640.104529"], ["thread-gone", "/memory/threads/1797786000.550344"], ["thread-long", "/memory/threads/1797920640.104529", "twelve"], ["thread-bad", "/memory/threads/nope"],
  ["context", "/context"], ["context-real", "/context", "real"], ["context-unread", "/context", "empty"], ["context-over", "/context", "twelve"],
  ["prompt", "/prompt"], ["skill", "/context/high-error-rate"], ["skill-always", "/context/house-rules"], ["skill-big", "/context/rca-format", "real"],
  ["skill-long", `/context/${"playbook-" + "x".repeat(110)}`, "twelve"], ["skill-missing", "/context/nope"],
  ["harness", "/harness"], ["harness-quiet", "/harness", "real"], ["harness-none", "/harness", "empty"], ["harness-odd", "/harness", "twelve"],
  ["check", "/harness/iteration-ceiling"], ["check-nudge", "/harness/log-gap"], ["check-none", "/harness/deadline", "empty"], ["check-missing", "/harness/nope-nope"],
  ["bench", "/bench"], ["bench-odd", "/bench", "real"], ["bench-none", "/bench", "empty"], ["bench-long", "/bench", "twelve"],
  ["people", "/people"], ["people-real", "/people", "real"], ["people-open", "/people", "empty"], ["people-long", "/people", "twelve"], ["people-left", "/people", "left"],
  ["users", "/users"], ["account", "/account"], ["more", "/more"], ["not-found", "/nowhere"],
];

// the Cluster pages that draw a map (a namespace with nothing in it, a cluster that did not answer and one that is not there draw none)
const MAPPED = new Set(["kube", "kube-monitoring", "kube-real", "kube-long"]);
const PAGES = ALL.filter(([name]) => !ONLY || ONLY.test(name));

// In the page: the incident's way lies across on a wide page and hangs down on a phone, and a block of the page never touches the next.
function incidentChecks([narrow, width]) {
  const p = [];
  // the pane stands after the page below 960px, so the thread's link is also at the top
  const phone = document.querySelector(".nj-only-phone");
  if (phone && (getComputedStyle(phone).display === "contents") !== (width < 960)) p.push(`the phone's thread link is ${getComputedStyle(phone).display} at ${width}px`);
  const steps = [...document.querySelectorAll(".nj-way > li")].map((li) => li.getBoundingClientRect());
  if (steps.length > 1) {
    const down = steps[1].top >= steps[0].bottom - 1;
    if (down !== narrow) p.push(`the way ${down ? "hangs down" : "lies across"} where it should ${narrow ? "hang down" : "lie across"}`);
  }
  document.querySelectorAll(".nj-aside nav a, nav[aria-labelledby=on-this-page] a").forEach((a) => {
    if (a.getBoundingClientRect().height < 24) p.push(`contents entry ${a.textContent} is under 24px tall`);
  });
  return p;
}

// In the page, on a phone: page numbers and filter chips are 40px high to touch.
function touch() {
  return [...document.querySelectorAll(".nj-pages > li > :not([data-off]), .nj-chip")].filter((el) => el.getClientRects().length && el.getBoundingClientRect().height < 40)
    .slice(0, 3).map((el) => `${el.textContent.trim().slice(0, 16) || el.className} is ${el.getBoundingClientRect().height.toFixed(0)}px high`);
}

// In the page: the blocks of the sheet stand apart (a margin reset once put a title row flush on the next block).
function gaps() {
  const kids = [...document.querySelector("main").children].filter((e) => e.getClientRects().length && !e.classList.contains("nj-sr"));
  return kids.slice(1).flatMap((e, i) => {
    const gap = e.getBoundingClientRect().top - kids[i].getBoundingClientRect().bottom;
    return gap < 0 ? [`${kids[i].className.split(" ")[0] || kids[i].tagName} overlaps ${e.className.split(" ")[0] || e.tagName} (${gap.toFixed(0)}px)`] : [];
  });
}

async function pages(b, servers) {
  for (const scheme of ["light", "dark"].filter((x) => !process.env.PAGES_SCHEME || x === process.env.PAGES_SCHEME)) for (const width of WIDTHS) {
    const ctx = await b.newContext({ viewport: { width, height: width < 500 ? 844 : 900 }, colorScheme: scheme });
    for (const [name, path, state = "drawn"] of PAGES) {
      // The fixtures have no harness for incident 303: the page asks, is told 404 and leaves the section out; the browser logs it.
      const page = await watch(await ctx.newPage(), `${name} ${width} ${scheme}`, (t) => ((name === "incident-long" || name.endsWith("-missing")) && /status of 404/.test(t)) || (name === "kube-down" && /status of 503/.test(t)));
      await page.goto(`${servers[state] || servers.drawn}${path}`);
      await page.waitForSelector("main h1");
      await page.waitForLoadState("networkidle");
      // the map comes in a chunk of its own, and its nodes show once React Flow has measured them
      const map = name.startsWith("topology") || MAPPED.has(name);
      if (map) await page.waitForSelector(".nj-map .react-flow__node[style*=\"visibility: visible\"], .nj-map-lost[role=alert]");
      if (map) await page.waitForTimeout(600); // the fit to the frame is a frame or two after the nodes show
      // A whole-page picture is taken with the window made as tall as the page, which the map's frame answers by laying itself out again, and
      // the picture shows the frame empty. The map is shown by its own picture, taken at the window's size.
      if (MAPPED.has(name)) await page.locator(".nj-map").screenshot({ path: `${run.out}/${name}-${width}-${scheme}-map.png` });
      await page.screenshot({ path: `${run.out}/${name}-${width}-${scheme}.png`, fullPage: true });
      const problems = [...await page.evaluate(wider), ...await page.evaluate(frames), ...await page.evaluate(gaps), ...await page.evaluate(controls)];
      if (name === "incident") problems.push(...await page.evaluate(incidentChecks, [width < 600, width]));
      if (name.startsWith("incidents") && width < 600) problems.push(...await page.evaluate(touch));
      console.log(name, width, scheme, problems.length ? problems.join("; ") : "ok");
      if (problems.length) fail();
      await page.csp();
      await page.close();
    }
    await ctx.close();
  }
}

// The sign-in page is no part of the shell: it is shot signed out, which the interception below says.
async function signIn(b, base) {
  for (const scheme of ["light", "dark"]) for (const width of WIDTHS) {
    const ctx = await b.newContext({ viewport: { width, height: width < 500 ? 844 : 900 }, colorScheme: scheme });
    const page = await watch(await ctx.newPage(), `sign-in ${width} ${scheme}`);
    await page.route("**/api/v1/auth/me", (r) => r.fulfill({ status: 401, json: { error: { code: "unauthenticated", message: "x" } } }));
    await page.goto(`${base}/sign-in`);
    await page.waitForSelector("form");
    await page.screenshot({ path: `${run.out}/sign-in-${width}-${scheme}.png` });
    const problems = [...await page.evaluate(wider), ...await page.evaluate(controls)];
    console.log("sign-in", width, scheme, problems.length ? problems.join("; ") : "ok");
    if (problems.length) fail();
    await page.csp();
    await ctx.close();
  }
}

module.exports = { pages, signIn, PAGES };
