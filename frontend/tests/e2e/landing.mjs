import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "msedge",
});
const page = await browser.newPage({
  baseURL: process.env.APP_URL || "http://localhost:5173",
  viewport: { width: 1440, height: 920 },
  reducedMotion: "reduce",
});
const errors = [],
  requests = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
page.on("request", (r) => {
  if (new URL(r.url()).pathname.startsWith("/api/"))
    requests.push(r.method() + " " + r.url());
});
page.setDefaultTimeout(6000);
const find = (s) => page.locator(s);
const click = (s) => find(s).click();
try {
  await page.goto("/");
  await find("h1").waitFor();
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await find("main").count(), 1);
  for (const id of ["how", "memory", "roles", "trust"]) {
    assert.equal(await find("#" + id).count(), 1, "Missing section #" + id);
    assert.ok(await find('header a[href="#' + id + '"]').count());
  }

  for (const [width, height] of [
    [1920, 1080],
    [1440, 900],
    [1366, 768],
    [1024, 768],
    [768, 1024],
    [740, 680],
    [500, 650],
    [390, 844],
    [375, 667],
    [320, 568],
    [820, 400],
    [568, 320],
  ]) {
    await page.setViewportSize({ width, height });
    const [scrollWidth, scrollHeight, heroBottom] = await page.evaluate(() => [
      document.documentElement.scrollWidth,
      document.documentElement.scrollHeight,
      document.querySelector(".lead").getBoundingClientRect().bottom,
    ]);
    assert.equal(scrollWidth, width, "Horizontal overflow at " + width);
    assert.ok(scrollHeight > height, "Landing should scroll at " + width);
    assert.ok(
      heroBottom <= height + 1 || height < 560,
      "Hero taller than first screen at " + width + " x " + height,
    );
    await find('.lead a[href="/demo"]').click({ trial: true });
    await find('header a[href="/sign-in"]').click({ trial: true });
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await click(".caseLink");
  await page
    .getByRole("dialog")
    .getByText("Open incident", { exact: true })
    .waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await click(".landingTheme");
  await find("html.dark").waitFor();
  await click(".landingTheme");
  await find("html:not(.dark)").waitFor();
  assert.deepEqual(requests, []);
  await page.setViewportSize({ width: 1440, height: 900 });
  await click("header a[href='#memory']");
  await page.waitForFunction(
    () => document.querySelector("#memory").getBoundingClientRect().top < 120,
  );
  await find("header .sign").click({ trial: true });
  await page.evaluate(() => window.scrollTo(0, 0));
  await click(".lead a[href='/demo']");
  await page.waitForURL("**/demo");
  await page
    .getByRole("heading", { name: /Choose (your|a demo) role/ })
    .waitFor();
  await page.goto("/");
  await click("header .sign");
  await page.waitForURL("**/sign-in");
  await find("form").waitFor();
  assert.deepEqual(errors, []);
  console.log("Scrollable landing checks passed at 12 viewport sizes.");
} finally {
  await browser.close();
}
