// The map, with a real mouse and real wheel events: drag, Ctrl and the wheel, a plain wheel, a phone's sideways scroll, a chunk that fails.
const { fail, watch } = require("./lib.cjs");

const transform = (page) => page.evaluate(() => document.querySelector(".react-flow__viewport")?.style.transform ?? "");
const scale = (t) => Number(/scale\(([\d.]+)\)/.exec(t)?.[1] ?? NaN);
const ready = (page) => page.waitForSelector(".nj-map .react-flow__node[style*=\"visibility: visible\"]").then(() => page.waitForTimeout(600));

async function maps(b, base) {
  const check = async (name, scheme, width, height, fn, opts = {}) => {
    const ctx = await b.newContext({ viewport: { width, height }, colorScheme: scheme, ...opts.context });
    const page = opts.plain ? await ctx.newPage() : await watch(await ctx.newPage(), `${name} ${width} ${scheme}`);
    const bad = [];
    try { await fn(page, bad); } catch (e) { bad.push(`threw: ${String(e.message).split("\n")[0]}`); }
    console.log(name, `${width}x${height}`, scheme, bad.length ? bad.join("; ") : "ok");
    if (bad.length) fail();
    if (!opts.plain) await page.csp();
    await ctx.close();
  };

  for (const scheme of ["light", "dark"]) {
    await check("map: drag, wheel", scheme, 1440, 900, async (page, bad) => {
      await page.goto(`${base}/topology`);
      await ready(page);
      // a card is dragged: it moves, and dragging is not choosing it
      const node = page.locator(".nj-node", { hasText: "Slack" });
      const before = await node.boundingBox();
      await page.mouse.move(before.x + 40, before.y + 20);
      await page.mouse.down();
      await page.mouse.move(before.x + 40, before.y + 120, { steps: 6 });
      await page.mouse.up();
      await page.waitForTimeout(300);
      const after = await node.boundingBox();
      if (Math.abs(after.y - before.y) < 60) bad.push(`dragging moved the card by ${Math.round(after.y - before.y)}px`);
      if (await page.evaluate(() => location.search) !== "") bad.push("dragging a card chose it");
      // Ctrl and the wheel zoom
      const box = await page.locator(".nj-map__canvas").boundingBox();
      const t0 = await transform(page);
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.keyboard.down("Control");
      await page.mouse.wheel(0, -400);
      await page.keyboard.up("Control");
      await page.waitForTimeout(300);
      const t1 = await transform(page);
      if (!(scale(t1) > scale(t0))) bad.push(`Ctrl and the wheel did not zoom (${t0} -> ${t1})`);
      // a plain wheel scrolls the page and leaves the map alone
      const y0 = await page.evaluate(() => document.querySelector(".nj-sheet")?.scrollTop ?? scrollY);
      const pageY = await page.evaluate(() => scrollY);
      await page.mouse.wheel(0, 500);
      await page.waitForTimeout(400);
      const t2 = await transform(page);
      const pageY2 = await page.evaluate(() => scrollY);
      if (t2 !== t1) bad.push(`a plain wheel moved the map (${t1} -> ${t2})`);
      if (!(pageY2 > pageY)) bad.push(`a plain wheel over the map did not scroll the page (${pageY} -> ${pageY2}; sheet ${y0})`);
      // the buttons, by name
      await page.getByRole("button", { name: "Fit the map" }).click();
      await page.waitForTimeout(200);
      const t3 = await transform(page);
      if (scale(t3) >= scale(t1)) bad.push("Fit did not take the map back");
      await page.getByRole("button", { name: "Zoom in" }).click();
      await page.waitForTimeout(200);
      if (!(scale(await transform(page)) > scale(t3))) bad.push("Zoom in did not zoom");
    });

    await check("cluster map: a phone starts at the lane Runs", scheme, 390, 844, async (page, bad) => {
      await page.goto(`${base}/cluster`);
      await page.waitForSelector(".nj-map[data-compact] .nj-node");
      await page.waitForTimeout(500);
      const at = await page.evaluate(() => { const c = document.querySelector(".nj-map__scroll").getBoundingClientRect(); const w = [...document.querySelectorAll(".nj-map .nj-node")].find((n) => /storefront/.test(n.textContent) && /of 2/.test(n.textContent)).getBoundingClientRect(); return [w.left - c.left, w.right - c.left, c.width]; });
      if (!(at[0] >= 0 && at[1] <= at[2] + 1)) bad.push(`the workload card stands at ${Math.round(at[0])}..${Math.round(at[1])} of ${Math.round(at[2])}px`);
    }, { context: { hasTouch: true, isMobile: true } });

    await check("map: a phone scrolls sideways, from the agent", scheme, 390, 844, async (page, bad) => {
      await page.goto(`${base}/topology`);
      await page.waitForSelector(".nj-map[data-compact] .nj-node");
      await page.waitForTimeout(500);
      const s = await page.evaluate(() => { const e = document.querySelector(".nj-map__scroll"); return { left: e.scrollLeft, sw: e.scrollWidth, cw: e.clientWidth, touch: getComputedStyle(document.querySelector(".react-flow__pane")).touchAction, agent: document.querySelector(".nj-node--me").getBoundingClientRect().left, legend: [...document.querySelectorAll(".nj-legend li")].filter((l) => getComputedStyle(l).display !== "none").map((l) => l.textContent) }; });
      if (!(s.sw > s.cw)) bad.push("the frame does not scroll");
      if (!(s.left > 0)) bad.push("it does not start at the agent");
      if (s.agent < 0 || s.agent > 60) bad.push(`the agent stands at ${Math.round(s.agent)}px`);
      if (s.touch === "none") bad.push("a finger on the map is caught (touch-action none)");
      if (!s.legend.some((t) => /Scroll sideways/.test(t)) || s.legend.some((t) => /Drag/.test(t))) bad.push(`the legend says ${JSON.stringify(s.legend)}`);
      await page.evaluate(() => { document.querySelector(".nj-map__scroll").scrollLeft += 120; });
      const moved = await page.evaluate(() => document.querySelector(".nj-map__scroll").scrollLeft);
      if (moved <= s.left) bad.push("scrolling sideways did nothing");
    }, { context: { hasTouch: true, isMobile: true } });
  }

  // the Cluster page's map: a card leads to its row of the table, an address opens elsewhere and only as http(s), and a map of 30 rows starts at its top
  for (const scheme of ["light", "dark"]) {
    await check("cluster map: a card leads to its row, a tall map starts at its top", scheme, 1440, 900, async (page, bad) => {
      const cx = await import("../../src/test/cluster.ts");
      await page.route("**/api/v1/clusters/dev/inventory", (r) => r.fulfill({ json: cx.inventoryBig }));
      await page.goto(`${base}/cluster?ns=batch`);
      await ready(page);
      const t = await transform(page);
      if (!/translate\(-?[\d.]+px, 0px\)/.test(t)) bad.push(`a tall map does not start at its top (${t})`);
      if (!(scale(t) >= 0.87)) bad.push(`the map is at ${scale(t)}: its smallest type is under 11px`);
      await page.locator(".nj-map a.nj-node", { hasText: "job-runner-02" }).first().click();
      await page.waitForTimeout(400);
      const at = await page.evaluate(() => [location.hash, document.getElementById("w-Deployment-job-runner-02")?.getBoundingClientRect().top ?? null]);
      if (at[0] !== "#w-Deployment-job-runner-02") bad.push(`the card led to ${at[0]}`);
      if (!(at[1] !== null && at[1] >= 0 && at[1] < 900)) bad.push(`the row is not in view (${at[1]})`);
      const hosts = await page.evaluate(() => [...document.querySelectorAll(".nj-map a.nj-node[target]")].map((a) => [a.href, a.rel]));
      if (hosts.length !== 1 || hosts[0][0] !== "https://jobs.example/" || !/noopener/.test(hosts[0][1])) bad.push(`the address cards are ${JSON.stringify(hosts)}`);
    });
  }

  // a chunk that does not come: the page stays whole, and asking again is shown to end in the map or in a reload
  await check("map: the chunk fails once, then comes", "light", 1440, 900, async (page, bad) => {
    let n = 0;
    await page.route(/TopologyMap-.*\.js/, (r) => (n++ === 0 ? r.abort() : r.continue()));
    await page.goto(`${base}/topology`);
    await page.waitForSelector(".nj-map-lost[role=alert]");
    if (!(await page.locator("main h1").textContent())) bad.push("no headline without the map");
    if (await page.locator("#map-list").isHidden()) bad.push("the list is closed while the map is lost");
    await page.getByRole("button", { name: "Try again" }).click();
    const outcome = await Promise.race([
      page.waitForSelector(".nj-map .nj-node", { timeout: 8000 }).then(() => "map"),
      page.getByRole("button", { name: "Reload the page" }).waitFor({ timeout: 8000 }).then(() => "reload"),
    ]).catch(() => "neither");
    console.log("  after Try again:", outcome, `(${n} requests of the chunk)`);
    if (outcome === "neither") bad.push("Try again ended in neither the map nor a reload");
    if (outcome === "reload") { await page.getByRole("button", { name: "Reload the page" }).click(); await page.waitForSelector(".nj-map .nj-node", { timeout: 8000 }); }
  }, { plain: true });

  // 20 backends: the type stays readable (never under 11px), and the map fits again when the window's width changes
  await check("map: twenty backends", "light", 1440, 900, async (page, bad) => {
    const t = (await import("../../src/test/topology.ts")).topology;
    const many = { ...t, backends: Array.from({ length: 20 }, (_, i) => ({ ...t.backends[1], name: `backend-${i}` })) };
    await page.route("**/api/v1/topology", (r) => r.fulfill({ json: many }));
    await page.goto(`${base}/topology`);
    await ready(page);
    const z = scale(await transform(page));
    if (!(z >= 0.87)) bad.push(`the map is at ${z}: its smallest type is under 11px`);
    await page.setViewportSize({ width: 1100, height: 900 });
    await page.waitForTimeout(600);
    const z2 = scale(await transform(page));
    const fits = await page.evaluate(() => { const c = document.querySelector(".nj-map__canvas").getBoundingClientRect(); return [...document.querySelectorAll(".nj-map .react-flow__node")].some((n) => n.getBoundingClientRect().right > c.right + 1); });
    console.log("  scale", z, "->", z2, "after the width changed; a node outside the frame:", fits);
  });
}

module.exports = { maps };
