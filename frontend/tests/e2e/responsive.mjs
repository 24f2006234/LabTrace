import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "msedge",
});
const page = await browser.newPage({
  baseURL: process.env.APP_URL || "http://localhost:5173",
});
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
page.setDefaultTimeout(8000);
try {
  await page.goto("/demo");
  await page.getByText("Administrator", { exact: true }).click();
  await page.waitForURL("**/dashboard");
  const routes = [
    "/dashboard",
    "/laboratories/LAB-01",
    "/equipment",
    "/incidents",
    "/incidents/new",
    "/troubleshooting/INC-1050",
    "/analytics",
    "/memory",
    "/maintenance",
    "/comparison",
    "/analyzer",
    "/root-cause",
    "/collective",
    "/",
  ];
  for (const route of routes) {
    await page.goto(route);
    await page.locator("h1").first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    for (const width of [1920, 1440, 1024, 768, 375, 320]) {
      await page.setViewportSize({ width, height: 850 });
      await page.waitForTimeout(350);
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        ),
        0,
        route + " overflowed at " + width,
      );
    }
    if (route.startsWith("/laboratories")) {
      await page.getByRole("button", { name: "PC-07 Fault reported" }).click();
      const drawer = page.getByRole("dialog");
      await drawer.waitFor();
      assert.ok(
        await drawer.evaluate((el) => el.scrollWidth <= el.clientWidth),
      );
      await page.keyboard.press("Escape");
    }
  }
  assert.deepEqual(errors, []);
  console.log(
    "Responsive checks passed for " + routes.length + " routes at 6 widths",
  );
} finally {
  await browser.close();
}
