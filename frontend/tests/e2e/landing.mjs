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
  assert.equal(await find('a[href^="#"]').count(), 0);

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
    const size = await page.evaluate(() => [
      document.documentElement.scrollWidth,
      document.documentElement.scrollHeight,
    ]);
    assert.deepEqual(
      size,
      [width, height],
      "Page overflow at " + width + " x " + height,
    );
    await find('main a[href="/demo"]').click({ trial: true });
    await find('header a[href="/sign-in"]').click({ trial: true });
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await click(".caseLink");
  await page.getByRole("dialog").getByText("Verified fix").waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await click(".landingTheme");
  await find("html.dark").waitFor();
  await click(".landingTheme");
  await find("html:not(.dark)").waitFor();
  assert.deepEqual(requests, []);
  await click("main a[href='/demo']");
  await page.waitForURL("**/demo");
  await page.getByText("Choose a demo role", { exact: true }).waitFor();
  await page.goto("/");
  await click("header .sign");
  await page.waitForURL("**/sign-in");
  await find("form").waitFor();
  assert.deepEqual(errors, []);
  console.log("Single-screen landing checks passed at 12 viewport sizes.");
} finally {
  await browser.close();
}
