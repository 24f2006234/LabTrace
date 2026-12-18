import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "msedge",
  headless: true,
});
const page = await browser.newPage({
  baseURL: process.env.APP_URL || "http://localhost:5173",
  viewport: { width: 1280, height: 900 },
});
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.setDefaultTimeout(6000);
const text = (s) => page.getByText(s, { exact: true }).first();
const click = (s) => text(s).click();
const field = (s) => page.getByLabel(s, { exact: true });
const go = async (s) => {
  await page.goto(s);
  await page.locator("h1").first().waitFor();
};
try {
  await go("/users");
  assert.match(page.url(), /sign-in/);
  await click("Choose a demo role");
  await click("Student");
  await text("Access restricted").waitFor();
  await go("/laboratories/LAB-01");
  await page.getByRole("button", { name: "PC-07 Fault reported" }).click();
  await click("Report issue");
  await click("Continue");
  await field("Incident title").fill("USB disconnects");
  await field("Symptom description").fill("USB device missing on upload");
  await page.locator("select[name=category]").selectOption("Connectivity");
  await page.locator("input[type=datetime-local]").fill("2026-01-01T09:00");
  await click("Continue");
  await click("Continue");
  await click("Submit incident");
  await click("Start troubleshooting");
  await page.getByRole("button", { name: /1\. Connect through/ }).waitFor();
  await click("Attempted");
  await page.getByText("Outcome recorded").first().waitFor();
  await click("Successful");
  await page.getByText("Review incident", { exact: false }).click();
  await click("Confirm resolution");
  await page.reload();
  await text("Resolved").waitFor();
  await go("/memory");
  await page.getByPlaceholder("Search", { exact: true }).fill("PC-07");
  await page.locator("main a.card").first().click();
  await text("Unverified").waitFor();
  await go("/comparison");
  await click("Confirm failure");
  await click("Confirm success");
  await click("Start Student B’s session");
  await text("1. Connect through the rear USB port").waitFor();
  await click("Memory ON");
  await click("Memory OFF");
  await click("Inspect source · Session 1");
  await page.keyboard.press("Escape");
  await go("/demo");
  await click("Technician");
  await page.waitForURL("**/dashboard");
  await go("/maintenance");
  await page.locator("main button.item").first().click();
  await page
    .getByRole("dialog")
    .locator("select")
    .last()
    .selectOption("Completed");
  await click("Save maintenance");
  await page
    .locator(".pill")
    .filter({ hasText: "Completed" })
    .first()
    .waitFor();
  await go("/settings");
  await click("Appearance");
  await click("dark");
  await page.reload();
  await page.locator("html.dark").waitFor();
  await go("/demo");
  await click("Administrator");
  await page.waitForURL("**/dashboard");
  await go("/equipment");
  await click("Add equipment");
  await page
    .getByRole("textbox", { name: "Name", exact: true })
    .fill("Test workstation");
  await field("Equipment ID").fill("PC-101");
  await field("Specifications").fill("Intel i5");
  await click("Save changes");
  await click("PC-101");
  await click("QR identification");
  const png = await page.locator("svg#qr").screenshot();
  await go("/scan");
  await page
    .locator("input[type=file]")
    .setInputFiles({ name: "pc101.png", mimeType: "image/png", buffer: png });
  await text("Identified · PC-101").waitFor();
  await click("Scan again");
  await field("Equipment ID").fill("PC-101");
  await click("Find device");
  await click("Open equipment");
  await text("PC-101").first().waitFor();
  assert.deepEqual(errors, []);
  console.log("Browser workflows passed");
} catch (e) {
  console.log((await page.locator("body").innerText()).slice(-1150), errors);
  throw e;
} finally {
  await browser.close();
}
