// What a reader does with the keyboard and the pointer on the pages' own parts: the finder, the preview beside the list,
// and what stands still when the device asks for no motion.
const { run, fail, watch } = require("./lib.cjs");

// `fixture404`: the choice leads to an incident the fixtures have no detail of; the page says so, the browser logs the 404.
const check = async (b, name, opts, fn, fixture404 = false) => {
  const ctx = await b.newContext({ colorScheme: "light", ...opts });
  const page = await watch(await ctx.newPage(), `${name} ${opts.viewport.width}x${opts.viewport.height}`, (t) => fixture404 && /status of 404/.test(t));
  const bad = [];
  try { await fn(page, bad); } catch (e) { bad.push(`threw: ${String(e.message).split("\n")[0]}`); }
  console.log(name, `${opts.viewport.width}x${opts.viewport.height}`, bad.length ? bad.join("; ") : "ok");
  if (bad.length) fail();
  await page.csp();
  await ctx.close();
};
const at = (page) => page.evaluate(() => location.pathname + location.search);

async function keyboard(b, base) {
  const desk = { viewport: { width: 1440, height: 900 } };
  // The finder from the keyboard alone: Ctrl+K opens it on its field, typing narrows, Enter goes, and Escape gives the focus back.
  await check(b, "finder from the keyboard", desk, async (page, bad) => {
    await page.goto(`${base}/incidents`);
    await page.waitForSelector(".nj-rows a");
    await page.locator(".nj-find").focus();
    await page.keyboard.press("Control+k");
    await page.waitForSelector(".nj-finder");
    if (!(await page.evaluate(() => document.activeElement?.closest(".nj-finder") && document.activeElement.tagName === "INPUT"))) bad.push("the finder opens with the focus outside its field");
    await page.keyboard.type("users");
    await page.waitForSelector('[cmdk-item]:has-text("Users")');
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => location.pathname === "/users", null, { timeout: 5000 }).catch(() => bad.push(`Enter did not go to Users (at ${location.pathname})`));
    await page.waitForSelector(".nj-finder", { state: "detached", timeout: 3000 }).catch(() => bad.push("the finder stays open after Enter"));
    await page.keyboard.press("Control+k");
    await page.waitForSelector(".nj-finder");
    await page.keyboard.press("Escape");
    await page.waitForSelector(".nj-finder", { state: "detached" });
    if (await page.evaluate(() => document.activeElement === document.body)) bad.push("after Escape the focus is on the page's body");
    // Down and Enter, the way a person who does not type chooses.
    await page.keyboard.press("Control+k");
    await page.waitForSelector(".nj-finder");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await page.waitForSelector(".nj-finder", { state: "detached", timeout: 5000 }).catch(() => bad.push("the second choice did not close the finder"));
  }, true);
  // The preview stands beside the list at 1440 and is not there at 1024.
  for (const [width, want] of [[1440, true], [1024, false]]) {
    await check(b, `the preview ${want ? "is" : "is not"} beside the list`, { viewport: { width, height: 900 } }, async (page, bad) => {
      await page.goto(`${base}/incidents`);
      await page.waitForSelector(".nj-rows a");
      await page.hover(".nj-rows a");
      await page.waitForTimeout(400);
      const has = await page.locator('aside[aria-label="Preview"]').count();
      if (!!has !== want) bad.push(`the preview ${has ? "is" : "is not"} there at ${width}px`);
      if (want) {
        const box = await page.evaluate(() => [document.querySelector(".nj-rows").getBoundingClientRect().right, document.querySelector('aside[aria-label="Preview"]').getBoundingClientRect().left]);
        if (box[1] < box[0] - 1) bad.push("the preview overlaps the list");
        await page.screenshot({ path: `${run.out}/preview-${width}.png` });
      }
    });
  }
  // Reduced motion: nothing is running that is not the page's own business, however long the page waits for a read.
  await check(b, "reduced motion", { ...desk, reducedMotion: "reduce" }, async (page, bad) => {
    await page.route((u) => u.pathname === "/api/v1/incidents", (r) => setTimeout(() => r.continue().catch(() => {}), 3000));
    await page.goto(`${base}/incidents?severity=critical`);
    await page.waitForSelector(".nj-bone");
    await page.waitForTimeout(500);
    const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running" && a.effect?.getComputedTiming().activeDuration > 1).map((a) => a.animationName || a.constructor.name));
    if (running.length) bad.push(`${running.length} animation(s) still run: ${[...new Set(running)].join(", ")}`);
    const bones = await page.evaluate(() => getComputedStyle(document.querySelector(".nj-bone")).animationName);
    if (bones !== "none") bad.push(`a bone still has the animation ${bones}`);
  });
  await check(b, "the way hangs down on a phone", { viewport: { width: 390, height: 844 } }, async (page, bad) => {
    await page.goto(`${base}/incidents/112`);
    await page.waitForSelector(".nj-way");
    const tops = await page.evaluate(() => [...document.querySelectorAll(".nj-way > li")].map((li) => Math.round(li.getBoundingClientRect().top)));
    if (!(tops.length > 1 && tops.every((t, i) => i === 0 || t > tops[i - 1]))) bad.push(`the steps are not one under the other: ${tops}`);
  });
}

module.exports = { keyboard };
