// What the pages DO, not how they look. The browser's own clock moves time (page.clock): an hour offline and ten minutes
// away are a fastForward, and nothing here waits for them.
const { run, fail, watch } = require("./lib.cjs");

async function behaviour(b, base) {
  const check = async (name, scheme, width, height, fn, extra = {}) => {
    const ctx = await b.newContext({ viewport: { width, height }, colorScheme: scheme, ...extra });
    // Going offline is a failed fetch, which the browser logs as a console error: it is the point.
    const page = await watch(await ctx.newPage(), `${name} ${width}x${height} ${scheme}`, (t) => /Failed to load resource|ERR_INTERNET_DISCONNECTED/.test(t));
    const bad = [];
    try { await fn(page, ctx, bad); } catch (e) { bad.push(`threw: ${String(e.message).split("\n")[0]}`); }
    console.log(name, `${width}x${height}`, scheme, bad.length ? bad.join("; ") : "ok");
    if (bad.length) fail();
    await page.csp();
    await ctx.close();
  };
  for (const scheme of ["light", "dark"]) {
    // 1. The phone has tabs, not a drawer: the sidebar is not there, the tabs are, and More leads to the rest.
    await check("tabs instead of a drawer", scheme, 390, 844, async (page, _c, bad) => {
      await page.goto(`${base}/incidents?severity=critical`);
      await page.waitForSelector(".nj-rows a");
      if (await page.evaluate(() => getComputedStyle(document.querySelector(".nj-rail")).display !== "none")) bad.push("the sidebar is shown on a phone");
      if (await page.locator(".nj-tabs a").count() < 3) bad.push("the phone has no tabs");
      await page.click('.nj-tabs a[href="/more"]');
      await page.waitForSelector('main h1');
      if (await page.evaluate(() => location.pathname) !== "/more") bad.push("More did not open More");
      if (await page.locator('.nj-tabs a[aria-current=page]').getAttribute("href") !== "/more") bad.push("the tab for More is not the current one");
      await page.click('main a[href="/postmortems"]');
      await page.waitForFunction(() => location.pathname === "/postmortems");
      if (await page.locator('.nj-tabs a[aria-current=page]').getAttribute("href") !== "/more") bad.push("Postmortems, a place under More, does not keep More current");
      await page.screenshot({ path: `${run.out}/tabs-390-${scheme}.png` });
    });
    // 2. An hour offline: the page keeps its data and says it is old, and a page opened meanwhile says it could not be read.
    await check("an hour offline", scheme, 1440, 800, async (page, ctx, bad) => {
      await page.clock.install();
      await page.goto(`${base}/incidents/112`);
      await page.waitForSelector(".nj-way");
      await ctx.setOffline(true);
      await page.clock.fastForward("01:00:00");
      await page.waitForSelector(".nj-live[data-state=old]", { timeout: 5000 }).catch(() => bad.push("an open page does not say it could not refresh after an hour offline"));
      if (await page.locator(".nj-way").count() === 0) bad.push("the open page lost its data");
      await page.click('.nj-rail a[href="/postmortems"]');
      await page.waitForSelector("text=could not be read", { timeout: 5000 }).catch(() => bad.push("a page opened offline does not say it could not be read"));
      if (await page.locator(".nj-bone").count()) bad.push("bones are still on the page");
      await page.screenshot({ path: `${run.out}/offline-${scheme}.png` });
      // Back online, it comes back by itself within the minute the failed read waits.
      await ctx.setOffline(false);
      await page.clock.fastForward("01:00");
      await page.waitForSelector(".nj-rows a", { timeout: 5000 }).catch(() => bad.push("a page that failed does not come back by itself"));
    });
    // 3. Back after ten minutes on another page lands where the reader was.
    await check("back after ten minutes", scheme, 390, 844, async (page, _c, bad) => {
      await page.clock.install();
      await page.goto(`${base}/incidents/112`);
      await page.waitForSelector(".nj-way");
      await page.evaluate(() => scrollTo(0, 2000));
      const was = await page.evaluate(() => scrollY);
      if (was < 1000) bad.push(`the page is too short to test (${was}px)`);
      await page.evaluate(() => document.querySelector('a[href="/postmortems"]').click());
      await page.waitForFunction(() => location.pathname === "/postmortems");
      await page.waitForSelector(".nj-rows a");
      await page.clock.fastForward("10:00");
      await page.goBack();
      await page.waitForSelector(".nj-way", { timeout: 5000 }).catch(() => bad.push("Back did not bring the incident page back whole"));
      await page.waitForTimeout(500);
      const now = await page.evaluate(() => scrollY);
      if (Math.abs(now - was) > 40) bad.push(`Back landed at ${now}px, the reader was at ${was}px`);
    });
    // 4. A link to a part of a page lands below the bar, not under it.
    await check("hash link under the bar", scheme, 390, 844, async (page, _c, bad) => {
      await page.goto(`${base}/incidents/112#remediation`);
      await page.waitForSelector("#remediation");
      await page.waitForTimeout(500);
      const r = await page.evaluate(() => ({ top: document.getElementById("remediation").getBoundingClientRect().top, bar: document.querySelector(".nj-bar").getBoundingClientRect().bottom }));
      if (r.top < r.bar) bad.push(`the part starts at ${r.top.toFixed(0)}px, under the bar that ends at ${r.bar.toFixed(0)}px`);
    });
  }
  // 5. The contents write addresses the page can open: a hash opened or reloaded lands on its part, Back steps through the entries and then out to the list.
  await check("incident contents history", "light", 1440, 900, async (page, _c, bad) => {
    const link = (id) => `nav[aria-labelledby=on-this-page] a[href="#${id}"], nav[aria-labelledby=on-this-page] a[href="/incidents/112#${id}"]`;
    const at = (h) => page.waitForFunction((x) => location.pathname + location.hash === x, h, { timeout: 5000 }).catch(() => bad.push(`address is not ${h}`));
    const y = () => page.evaluate(() => scrollY);
    await page.goto(`${base}/incidents`);
    await page.waitForSelector(".nj-rows a");
    await page.click('.nj-rows a[href="/incidents/112"]');
    await page.waitForSelector("#on-this-page");
    await page.click(link("remediation")); await at("/incidents/112#remediation");
    await page.click(link("happened")); await at("/incidents/112#happened");
    if (await y() <= 0) bad.push("an entry did not scroll");
    await page.goBack(); await at("/incidents/112#remediation");
    await page.waitForTimeout(300);
    if (await y() <= 0) bad.push("Back to an entry lost its place");
    await page.goBack(); await at("/incidents/112");
    // A hash that cannot be decoded is no reason to lose the page.
    for (const hash of ["#%", "#%E0%A4%A"]) {
      await page.goto(`${base}/incidents/112${hash}`);
      await page.waitForSelector(".nj-way", { timeout: 8000 }).catch(() => bad.push(`${hash} lost the page`));
      if (await page.evaluate(() => document.body.textContent.includes("could not be drawn"))) bad.push(`${hash} shows the error page`);
    }
    for (const how of ["open", "reload"]) {
      if (how === "open") await page.goto(`${base}/incidents/112#remediation`); else await page.reload();
      await page.waitForSelector("#remediation");
      await page.waitForTimeout(400);
      if (await y() <= 0) bad.push(`a hash ${how === "open" ? "opened" : "reloaded"} stays at the top`);
    }
  });
  // 6. The draft's download runs under the shipped CSP: a Blob URL click saves postmortem-112.md with the draft's own text; a hash on /digests names the day shown.
  await check("postmortem download and digest hash", "light", 1440, 900, async (page, _c, bad) => {
    await page.goto(`${base}/incidents/112/postmortem`);
    await page.waitForSelector("main h1");
    const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 5000 }).catch(() => null), page.click('button:has-text("Download")')]);
    if (!dl) bad.push("no download started");
    else {
      if (dl.suggestedFilename() !== "postmortem-112.md") bad.push(`saved as ${dl.suggestedFilename()}`);
      const text = require("fs").readFileSync(await dl.path(), "utf8");
      const want = (await (await fetch(`${base}/api/v1/incidents/112/postmortem`)).json()).markdown;
      if (text !== want) bad.push("the file is not the draft's markdown");
    }
    await page.csp();
    await page.goto(`${base}/digests#digest-2026-12-20`);
    await page.waitForSelector(".nj-picks a");
    await page.waitForTimeout(400);
    const st = await page.evaluate(() => [document.querySelector(".nj-picks [aria-current=true]")?.getAttribute("href"), document.querySelector("section.nj-scene")?.id]);
    if (!st[0]?.endsWith("#digest-2026-12-20")) bad.push(`the day named by the hash is not the one shown (${st[0]})`);
    if (st[1] !== "digest-2026-12-20") bad.push(`the page's own day is ${st[1]}`);
  }, { acceptDownloads: true });
}

module.exports = { behaviour };
