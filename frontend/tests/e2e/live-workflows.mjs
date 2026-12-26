import { chromium } from "playwright";
import assert from "node:assert/strict";
const baseURL = process.env.LABTRACE_SYNTHETIC_URL;
assert.match(
  baseURL ?? "",
  /^http:\/\/127\.0\.0\.1:\d+$/,
  "Use scripts/test_fullstack.py",
);
const password = "LabTrace-Demo2026!";
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "msedge",
});
const p = await browser.newPage({ baseURL, reducedMotion: "reduce" });
const errors = [];
p.setDefaultTimeout(15000);
p.on("pageerror", (e) => errors.push(e.message));
p.on("response", (r) => {
  if (
    r.status() >= 400 &&
    !(r.status() === 401 && r.url().endsWith("/auth/me"))
  )
    errors.push(r.status() + " " + r.url());
});
p.on("console", (m) => {
  if (m.type() === "error" && !m.text().includes("401"))
    errors.push(m.text().slice(0, 160));
});
const text = (s) => p.getByText(s, { exact: true }).first(),
  click = (s) => text(s).click(),
  field = (s) => p.getByLabel(s, { exact: true });
async function route(path) {
  console.log("Route", path.split("/")[1]);
  await p.goto(path);
  await p.locator("h1").first().waitFor();
  assert.equal(await p.getByText("Unable to load this view").count(), 0, path);
}
async function login(role) {
  const label = {
    student: "Student",
    technician: "Technician",
    admin: "Administrator",
  }[role];
  if (label) {
    await route("/demo");
    await p.getByRole("link", { name: "Sign in as " + label }).click();
    await text(label + " sign in").waitFor();
  } else {
    await route("/sign-in");
  }
  await field("Username").fill(role);
  await field("Password").fill(password);
  await p.getByRole("button", { name: "Sign in", exact: true }).click();
  await p.waitForURL("**/dashboard");
  await p.locator("main h1").first().waitFor();
}
async function logout() {
  await p.getByRole("button", { name: "Profile", exact: true }).click();
  await click("Sign out");
  await p.waitForURL("**/sign-in");
  await p.goto("/equipment");
  await p.waitForURL("**/sign-in?next=*");
}
async function layouts(path) {
  await route(path);
  for (const width of [375, 768, 1024, 1440, 1920]) {
    await p.setViewportSize({ width, height: 850 });
    await p.waitForTimeout(180);
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      0,
      path + " overflow " + width,
    );
  }
}
async function report(title) {
  await route("/incidents/new?eq=PC-07");
  await click("Continue");
  await field("Incident title").fill(title);
  await field("Symptom description").fill(
    "USB device disappears during upload",
  );
  await p.locator("select[name=category]").selectOption("Connectivity");
  await p.locator("input[type=datetime-local]").fill("2026-01-01T09:00");
  await click("Continue");
  await p.locator("input[type=file]").setInputFiles({
    name: "fixture.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Synthetic USB report"),
  });
  await text("fixture.txt").waitFor();
  await click("Continue");
  await click("Submit incident");
  await click("View incident");
  await text(title).waitFor();
  await text("fixture.txt").waitFor();
  return new URL(p.url()).pathname;
}

async function saveSoftwareSetup(environment, python, version) {
  await route("/equipment/PC-03");
  await click("Specifications");
  await click(version === 1 ? "Record software setup" : "Update software setup");
  await field("Approved Python environment").fill(environment);
  await field("Python version").fill(python);
  await field("Course packages, one per line").fill("opencv-python==4.10.0.84");
  await click("Save software setup");
  await p.getByText(`Setup v${version} · Verified`, { exact: false }).waitFor();
}

async function softwareReport(title) {
  await route("/incidents/new?eq=PC-03");
  await click("Continue");
  await field("Incident title").fill(title);
  await field("Symptom description").fill("Python in VS Code: ModuleNotFoundError: No module named 'cv2'");
  await p.locator("select[name=category]").selectOption("Software");
  await p.locator("input[type=datetime-local]").fill("2026-01-01T09:00");
  await click("Continue");
  await click("Continue");
  await click("Submit incident");
  await click("Start troubleshooting");
  return new URL(p.url()).pathname;
}
try {
  await login("student");
  if (process.argv[2] === "restart") {
    await route("/incidents");
    await text("Synthetic USB report").waitFor();
    await p.locator(".pill").filter({ hasText: "Resolved" }).first().waitFor();
    console.log("Restart persistence passed");
  } else {
    await layouts("/dashboard");
    await layouts("/collective");
    await layouts("/equipment/PC-07");
    await click("QR identification");
    const image = await p.locator("#qr").screenshot();
    await route("/scan");
    await p.locator("input[type=file]").setInputFiles({
      name: "label.png",
      mimeType: "image/png",
      buffer: image,
    });
    await click("Open equipment");
    await text("PC-07").waitFor();
    await route("/users");
    await text("Access restricted").waitFor();
    const path = await report("Synthetic USB report");
    await click("Troubleshoot");
    await click("Generate workflow · Memory on");
    await text("1. Reconnect the USB device").waitFor();
    await click("Compare memory ON / OFF");
    await text("Same order").waitFor();
    await field("Share confirmed outcome with equipment memory").check();
    await p.getByRole("button", { name: "Failed", exact: true }).click();
    await text("Retry save").waitFor();
    await layouts(path.replace("incidents", "troubleshooting"));
    await p.getByRole("button", { name: "Successful", exact: true }).click();
    await p.getByText("Review incident · Resolved").first().waitFor();
    await layouts("/memory?eq=PC-07");
    await text("unavailable").waitFor();
    const second = await report("Technician review fixture");
    await click("Escalate");
    await text("Escalated").waitFor();
    await logout();
    await login("technician");
    await layouts(second);
    await p
      .locator("main select")
      .filter({ has: p.locator("option", { hasText: "Unassigned" }) })
      .selectOption({ label: "Demo Technician" });
    await p
      .getByText(/Assignment|Assigned to Demo/)
      .first()
      .waitFor();
    await p
      .locator("main select")
      .filter({ has: p.locator("option", { hasText: "Diagnosing" }) })
      .selectOption({ label: "In progress" });
    await text("In Progress").waitFor();
    await field("Comment or repair note").fill("Synthetic inspection");
    await click("Add comment");
    await text("Synthetic inspection").waitFor();
    await click("Record verified repair");
    await click("Generate workflow · Memory on");
    await field("Record technician repair").check();
    await p.getByRole("button", { name: "Successful", exact: true }).click();
    await p.getByText("Review incident · Resolved").first().waitFor();
    await layouts("/maintenance");
    await click("Schedule maintenance");
    const dialog = p.getByRole("dialog");
    await dialog.locator("input[type=date]").fill("2026-12-10");
    await click("Save maintenance");
    await p
      .locator("button.item")
      .filter({ hasText: "Scheduled" })
      .first()
      .waitFor();
    await p
      .locator("main button.item")
      .filter({ hasText: "Scheduled" })
      .first()
      .click();
    await dialog.locator("select").last().selectOption("Completed");
    await dialog.locator("textarea").fill("Checked");
    await click("Save maintenance");
    await p
      .locator("button.item")
      .filter({ hasText: "Completed" })
      .first()
      .waitFor();
    await logout();
    await login("admin");
    for (const url of [
      "/dashboard",
      "/analytics",
      "/laboratories",
      "/users",
      "/root-cause",
      "/analyzer",
      "/settings",
      "/knowledge",
      "/notifications",
      "/incidents",
    ])
      await layouts(url);
    await route("/dashboard");
    const stats = await (await p.request.get("/api/dashboard/stats")).json();
    assert.equal(stats.total, 24);
    assert.equal(stats.active, 0);
    assert.equal(stats.resolved, 2);
    for (const [label, n] of Object.entries({
      Equipment: stats.total,
      "Active incidents": stats.active,
    })) {
      const cell = p
        .locator(".kpis .kpi")
        .filter({ has: p.getByText(label, { exact: true }) });
      assert.equal(await cell.locator("strong").innerText(), String(n));
    }
    await text(`${stats.distribution.operational} operational`).waitFor();
    const workspace = await (await p.request.get("/api/workspace")).json();
    const labs = await (await p.request.get("/api/laboratories")).json();
    assert.equal(workspace.users.length, 3);
    assert.equal(labs.length, 1);
    await route("/notifications");
    await click("Mark all as read");
    await text("All read").waitFor();
    await route("/analytics");
    await click("Generate report");
    await p.locator(".aiReport").waitFor();
    await route("/analyzer");
    await field("Log editor").fill("Temporary failure in name resolution");
    await click("Analyze inputs");
    await text("DNS resolution failure").waitFor();
    await click("Image");
    await p.getByText(/Image analysis is unavailable/).waitFor();
    await route("/users");
    await click("Add user");
    await field("Full name").fill("Synthetic student");
    await field("Username").fill("synthetic");
    await field("Initial password").fill(password);
    await click("Save profile");
    await text("Synthetic student").waitFor();
    await route("/equipment");
    await click("Add equipment");
    await dialog
      .getByRole("textbox", { name: "Name", exact: true })
      .fill("Synthetic workstation");
    await field("Equipment ID").fill("PC-00");
    await field("Specifications").fill("Synthetic specifications");
    await field("Manufacturer").fill("Lab");
    await field("Model").fill("Fixture");
    await field("Operating system").fill("Test OS");
    await click("Save changes");
    await dialog.waitFor({ state: "hidden" });
    await p.locator("main input[type=search]").fill("PC-00");
    await click("PC-00");
    await click("Specifications");
    await p.getByText(/Synthetic specifications/).waitFor();
    await route("/settings");
    await field("Full name").fill("Synthetic Administrator");
    await click("Save profile");
    await text("Changes saved").waitFor();
    await route("/dashboard");
    await p.getByRole("heading", { name: /^Good (morning|afternoon|evening), Synthetic$/ }).waitFor();
    await route("/laboratories");
    await p.locator("main a.card").first().click();
    await p.getByRole("button", { name: /PC-07/ }).first().waitFor();
    await layouts(new URL(p.url()).pathname);
    await p.getByRole("button", { name: "Change theme" }).click();
    await p.reload();
    await p.locator("html.dark").waitFor();
    await logout();
    await login("synthetic");
    await route("/incidents");
    await text("No matching records").waitFor();
    await logout();
    await login("technician");
    await saveSoftwareSetup("lab-cv-v1", "3.11", 1);
    await logout();
    await login("student");
    await softwareReport("Software setup test, first student");
    await p.getByRole("button", { name: /Generate workflow/ }).click();
    await p.getByRole("button", { name: /Select the project interpreter/ }).click();
    await field("Share confirmed outcome with equipment memory").check();
    await p.getByRole("button", { name: "Successful", exact: true }).click();
    await text("Review incident · Resolved").waitFor();
    await logout();
    await login("synthetic");
    const software = await softwareReport("Software setup test, second student");
    await click("Compare memory ON / OFF");
    const off = p.getByRole("region", { name: "Memory OFF", exact: true });
    const on = p.getByRole("region", { name: "Memory ON", exact: true });
    await off.getByText("1. Restart the affected application", { exact: true }).waitFor();
    await on.getByText("1. Select the project interpreter", { exact: true }).waitFor();
    await on.getByText("Confirmed on the current setup", { exact: true }).waitFor();
    await logout();
    await login("technician");
    await saveSoftwareSetup("lab-cv-v2", "3.12", 2);
    await logout();
    await login("synthetic");
    await route(software);
    await click("Compare memory ON / OFF");
    await on.getByText("1. Restart the affected application", { exact: true }).waitFor();
    await on.getByText("Previous setup · Needs re-verification", { exact: true }).waitFor();
    await on.getByText(/Current software setup.*lab-cv-v2/).waitFor();
    await logout();
    console.log(
      "Live role, QR, workflow, maintenance, layout and versioned software checks passed",
    );
  }
  assert.deepEqual(errors, []);
} catch (e) {
  console.error(new URL(p.url()).pathname, errors);
  throw e;
} finally {
  await browser.close();
}
