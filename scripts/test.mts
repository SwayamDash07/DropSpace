import { chromium } from "playwright-core";
import fs from "node:fs";
import assert from "node:assert/strict";
import JSZip from "jszip";
const browser = await chromium.launch({ channel: "chrome" });
const context = await browser.newContext({
  viewport: { width: 1320, height: 880 },
});
let p = await context.newPage();
const q = await browser.newPage({ viewport: { width: 390, height: 844 } });
for (const page of [p, q]) {
  page.setDefaultTimeout(5500);
  page.on("pageerror", (e) => console.log(e.message));
}
const base = "http://127.0.0.1:3100";
const btn = (name: string, page = p) =>
  page.getByRole("button", { name, exact: true }).click();
const field = (name: string, value: string, page = p) =>
  page.locator('[name="' + name + '"]').fill(value);
const see = (text: string, page = p) =>
  page.getByText(text, { exact: true }).first().waitFor();
const shot = async (name: string, page = p) => {
  await page.waitForTimeout(180);
  await page.screenshot({
    path: "docs/" + name + ".png",
    fullPage: !(await page.locator("[role=dialog]").count()),
  });
};
const mail = () =>
  fs
    .readFileSync("data/mail.txt", "utf8")
    .trim()
    .replace(/^https?:\/\/[^/]+/, base);
const pass = "Sample8822";
const sample = (name: string) => ({
  name,
  mimeType: "text/plain",
  buffer: Buffer.from("Session,Room\nNetworks,202\n"),
});
const send = (files: string | ReturnType<typeof sample>[], page = p) =>
  page.locator("[type=file]").first().setInputFiles(files);
const link = () => p.locator("input[readonly]").inputValue();
try {
  await p.goto(base);
  await see("Welcome back");
  await shot("login");
  const resend = p.getByRole("button", { name: "Resend confirmation link" });
  await p.locator("[type=email]").fill("swayam@example.test");
  assert.equal(await resend.count(), 0);
  await btn("Create account");
  await field("name", "Swayam");
  const email = "swayam" + Date.now().toString().slice(-6) + "@example.test";
  await p.locator("[type=email]").fill(email);
  await field("password", pass);
  await shot("registration");
  await btn("Create account");
  await see("Check your inbox");
  assert.equal(await p.locator("form input").count(), 0);
  assert.match(await p.locator("form").innerText(), /confirmation link/i);
  assert.ok(await resend.isVisible());

  await shot("verification");
  const waiting = p;
  p = await waiting.context().newPage();
  await p.goto(mail());
  await see("Hi, Swayam");
  await see("Successfully signed in.", waiting);
  await see("You may close this page.", waiting);
  await shot("confirmed", waiting);
  await shot("empty-dashboard");
  await waiting.close();
  await btn("New drop");
  await shot("new-drop");
  await p.locator("[name=hours]").selectOption("168");
  await p.locator("[name=cap]").selectOption("5");
  await send([sample("Workshop schedule.csv"), sample("Reading list.txt")]);
  await field("password", pass);
  await shot("upload");
  await btn("Create link");
  const first = await link();
  await shot("share");
  await btn("Close");
  await q.goto(first);
  await see("Protected drop", q);
  await shot("protected", q);
  await q.locator("input").fill("wrongpass");
  await btn("Unlock files", q);
  await see("Incorrect password.", q);
  await shot("wrong-password", q);
  await q.locator("input").fill(pass);
  await btn("Unlock files", q);
  await see("Download ZIP", q);
  await shot("download", q);
  for (const name of ["Download ZIP", "Download Reading list.txt"]) {
    const event = q.waitForEvent("download");
    await btn(name, q);
    const file = fs.readFileSync(await (await event).path());
    if (name === "Download ZIP")
      assert.equal(Object.keys((await JSZip.loadAsync(file)).files).length, 2);
    else assert.deepEqual(file, sample("").buffer);
  }
  await btn("Receive files");
  const request = await link();
  await shot("receive");
  await q.goto(request);
  await see("Drop files here", q);
  await shot("mobile-receive", q);
  await send("public/flight.svg", q);
  await shot("mobile-upload", q);
  await btn("Send files", q);
  await see("Files delivered", q);
  await shot("mobile-delivered", q);
  await see("Your file is ready");
  await shot("received-files");
  await btn("Close");
  await btn("New drop");
  await send([sample("Lab observations.csv")]);
  await btn("Create link");
  await link();
  await btn("Close");
  await shot("dashboard");
  await btn("Sent");
  await shot("sent");
  await btn("Received");
  await shot("received");
  await btn("All");
  await p.setViewportSize({ width: 390, height: 844 });
  await shot("mobile-dashboard");
  await p.setViewportSize({ width: 1320, height: 880 });
  await btn("History");
  await see("No history yet");
  await shot("empty-history");
  await btn("All");
  await p.getByLabel("Revoke").last().click();
  await shot("delete-transfer");
  await btn("Delete transfer");
  await see("Lab observations.csv");
  await p.getByRole("dialog").waitFor({ state: "hidden" });
  await q.goto(first);
  await see("This link has expired or been revoked.", q);
  await shot("revoked", q);
  for (const name of [
    "Lecture notes.txt",
    "Experiment results.csv",
    "Research outline.txt",
  ]) {
    await btn("New drop");
    await send([sample(name)]);
    await btn("Create link");
    await link();
    await btn("Close");
    await see(name);
    if (name === "Experiment results.csv") {
      await p.getByLabel("Revoke").first().click();
      await btn("Delete transfer");
      await p.getByRole("dialog").waitFor({ state: "hidden" });
    }
  }
  const db: import("../lib/types").Database = JSON.parse(
    fs.readFileSync("data/demo.json", "utf8"),
  );
  const owner = db.users.find((u) => u.email === email)!.id;
  const expired = db.drops.filter(
    (d) =>
      d.owner === owner &&
      ["Lecture notes.txt", "Research outline.txt"].includes(d.name),
  );
  assert.equal(expired.length, 2);
  expired.forEach(
    (d, i) =>
      (d.expires = new Date(Date.now() - (i + 1) * 3600000).toISOString()),
  );
  fs.writeFileSync("data/demo.json", JSON.stringify(db));
  await btn("History");
  await see("Expired");
  await see("Deleted");
  await shot("history");
  assert.equal(await p.locator(".past").count(), 4);
  for (const d of expired) assert.ok(!fs.existsSync("data/files/" + d.id));
  await p.setViewportSize({ width: 390, height: 844 });
  await shot("mobile-history");
  await p.setViewportSize({ width: 1320, height: 880 });
  await p.getByLabel("Select Lecture notes.txt").check();
  await p.getByLabel("Select Experiment results.csv").check();
  await shot("history-selection");
  await btn("Delete selected");
  await shot("history-confirm");
  await btn("Cancel");
  await p.locator(".history-actions input").check();
  await shot("history-all");
  await p.locator(".history-actions input").uncheck();
  await p.getByLabel("Select Lecture notes.txt").check();
  await p.getByLabel("Select Experiment results.csv").check();
  await btn("Delete selected");
  await btn("Delete permanently");
  await p
    .getByText("Lecture notes.txt", { exact: true })
    .waitFor({ state: "hidden" });
  assert.equal(await p.locator(".past").count(), 2);
  await shot("history-after");
  await p.getByRole("button", { name: /Delete permanently Research/ }).click();
  await shot("history-single");
  await btn("Delete permanently");
  await p
    .getByText("Research outline.txt", { exact: true })
    .waitFor({ state: "hidden" });
  await p.reload();
  await btn("History");
  await see("Deleted");
  assert.equal(await p.locator(".past").count(), 1);
  await btn("All");
  await see("Lab observations.csv");
  await btn("Sign out");
  await see("Signed out successfully.");
  await shot("logout");
  await btn("Forgot password?");
  await p.locator("[type=email]").fill(email);
  await shot("forgot");
  await btn("Send reset link");
  await see("Check your inbox");
  assert.equal(await p.locator("form input").count(), 0);
  assert.match(await p.locator("form").innerText(), /password reset link/i);
  await shot("reset-email");
  const resetTab = p;
  p = await context.newPage();
  await p.goto(mail());
  await see("Reset password");
  assert.equal(await p.locator("form input").count(), 1);
  assert.equal(await p.locator("form input").getAttribute("type"), "password");

  await field("password", pass + "x");
  await shot("reset");
  await see("Check your inbox", resetTab);
  await btn("Update password");
  await see("Lab observations.csv");
  await see("Successfully signed in.", resetTab);
  await see("You may close this page.", resetTab);
  await shot("reset-success", resetTab);
  await resetTab.close();
  await btn("Sign out");
  await see("Signed out successfully.");
  await p.locator("[type=email]").fill(email);
  await field("password", pass + "x");
  assert.equal(await p.getByText("Signed out successfully.").count(), 0);
  await shot("signin");
  await btn("Sign in");
  await see("Lab observations.csv");
  console.log("Passed");
} catch (e) {
  console.log(
    await p.locator("body").innerText(),
    await q.locator("body").innerText(),
  );
  throw e;
} finally {
  await browser.close();
}
