import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "msedge",
  args: [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
  ],
});
const p = await b.newPage({
  baseURL: process.env.APP_URL || "http://localhost:5173",
  viewport: { width: 1440, height: 1000 },
});
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
p.setDefaultTimeout(7000);
const click = (name) =>
  p.getByRole("button", { name, exact: true }).first().click();
const text = (s) => p.getByText(s, { exact: true }).first();
const open = async (path) => {
  await p.goto(path);
  await p.locator("h1").first().waitFor();
};
const shot = async (name) => {
  if (process.env.QA_SHOTS)
    await p.screenshot({ path: ".qa-" + name + ".jpg" });
};
const widths = async () => {
  for (const width of [320, 768, 1024, 1440]) {
    await p.setViewportSize({ width, height: 950 });
    await p.waitForTimeout(250);
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      0,
      p.url() + " at " + width,
    );
  }
};
try {
  await open("/demo");
  await text("Student").click();
  await p.waitForURL("**/dashboard");
  await open("/root-cause");
  await text("Access restricted").waitFor();
  await open("/analyzer?eq=PC-03");
  await p.getByLabel("Load a sample log").selectOption({ index: 1 });
  await click("Analyze inputs");
  await click("Review new incident");
  assert.equal(
    await p.getByLabel("Incident title", { exact: true }).inputValue(),
    "Missing Python dependency",
  );
  await open("/analyzer");
  await click("Voice");
  await click("Start recording");
  await click("Stop recording");
  await p.locator("audio").waitFor();
  await click("Cancel recording");
  await click("Image");
  await p
    .locator("input[type=file]")
    .first()
    .setInputFiles("public/lab-bench-light.jpg");
  await click("Remove image");
  await open("/incidents/new?eq=PC-07");
  await click("Continue");
  await click("Voice");
  await p.locator("select").first().selectOption("bn-IN");
  await click("Load sample transcript");
  await click("Image");
  await p
    .getByLabel("Choose a simulated screen")
    .selectOption("USB Device Not Recognized");
  await click("Error logs");
  await p
    .getByLabel("Log editor")
    .fill("Starting upload\navrdude: programmer is not responding");
  await click("Analyze inputs");
  await text("Apply suggestions to editable fields").waitFor();
  await shot("input");
  await widths();
  await click("Apply suggestions to editable fields");
  await p.locator("input[type=datetime-local]").fill("2026-01-01T09:00");
  await click("Continue");
  await click("Continue");
  await click("Submit incident");
  await text("Start troubleshooting").click();
  await text("Regenerate plan").waitFor();
  await p.getByLabel("Follow-up question").fill("What failed before?");
  await click("Ask");
  await p.locator("p[role=status].recall").waitFor();
  await shot("copilot");
  await click("Regenerate plan");
  await click("AI assistant");
  await click("What happened to PC-07?");
  await p.locator("[role=dialog] .recall").waitFor();
  await p.keyboard.press("Escape");
  await open("/collective");
  await widths();
  await shot("collective");
  await p
    .getByText(/Compatible workstations/)
    .first()
    .click();
  await click("Use as candidate");
  await p.reload();
  await p.locator(".event").filter({ hasText: "USB-19" }).first().waitFor();
  await open("/demo");
  await text("Technician").click();
  await p.waitForURL("**/dashboard");
  await open("/root-cause");
  await widths();
  await shot("root");
  await p.locator("main select").selectOption("Confirmed");
  await p
    .locator("main textarea")
    .fill("Switch fault confirmed in simulated staff inspection");
  p.once("dialog", (d) => d.accept());
  await click("Record staff review");
  await text("Staff findings").waitFor();
  await open("/maintenance");
  await p.getByLabel("Ranked equipment").selectOption("SW-02");
  await p.getByText(/Inspect SW-02/).waitFor();
  await open("/demo");
  await text("Administrator").click();
  await p.waitForURL("**/dashboard");
  await open("/analytics");
  await click("Generate report");
  await p.locator(".aiReport").waitFor();
  await widths();
  const download = p.waitForEvent("download");
  await click("Download text");
  assert.ok((await download).suggestedFilename().endsWith(".txt"));
  await open("/comparison");
  await click("Confirm failure");
  await click("Confirm success");
  await click("Start Student B’s session");
  await click("AI reasoning OFF");
  await p.getByText(/3 proposed steps/).waitFor();
  assert.deepEqual(errors, []);
  console.log("AI workflows passed");
} catch (e) {
  console.log(
    p.url(),
    errors,
    (await p.locator("body").innerText()).slice(-750),
  );
  throw e;
} finally {
  await b.close();
}
