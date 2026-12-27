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
const btn = (name, page = p) =>
  page.getByRole("button", { name, exact: true }).click();
const field = (name, value, page = p) =>
  page.locator('[name="' + name + '"]').fill(value);
const see = (text, page = p) =>
  page.getByText(text, { exact: true }).first().waitFor();
const shot = async (name, page = p) => {
  await page.waitForTimeout(180);
  await page.screenshot({ path: "docs/" + name + ".png", fullPage: true });
};
const mail = () =>
  fs
    .readFileSync("data/mail.txt", "utf8")
    .trim()
    .replace(/^https?:\/\/[^/]+/, base);
const pass = "Sample8822";
const sample = (name) => ({
  name,
  mimeType: "text/plain",
  buffer: Buffer.from("Session,Room\nNetworks,202\n"),
});
const send = (files, page = p) =>
  page.locator("[type=file]").first().setInputFiles(files);
const link = () => p.locator("input[readonly]").inputValue();
try {
  await p.goto(base);
  const resend = p.getByRole("button", { name: "Resend confirmation link" });
  await p.locator("[type=email]").fill("maya@example.test");
  assert.equal(await resend.count(), 0);
  await btn("Create account");
  await field("name", "Maya Patel");
  const email = "maya" + Date.now().toString().slice(-6) + "@example.test";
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
  await see("Hi, Maya");
  await see("Successfully signed in.", waiting);
  await see("You may close this page.", waiting);
  await waiting.close();
  await btn("New drop");
  await send([sample("Workshop schedule.csv"), sample("Reading list.txt")]);
  await field("password", pass);
  await shot("upload");
  await btn("Create link");
  const first = await link();
  await shot("share");
  await btn("Close");
  await q.goto(first);
  await see("Protected drop", q);
  await q.locator("input").fill("wrongpass");
  await btn("Unlock files", q);
  await see("Incorrect password.", q);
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
  await send("public/flight.svg", q);
  await btn("Send files", q);
  await see("Files delivered", q);
  await see("Your file is ready");
  await btn("Close");
  await btn("New drop");
  await send([sample("Lab observations.csv")]);
  await btn("Create link");
  await link();
  await btn("Close");
  await shot("dashboard");
  await p.getByLabel("Revoke").last().click();
  await btn("Delete transfer");
  await see("Lab observations.csv");
  await q.goto(first);
  await see("This link has expired or been revoked.", q);
  await btn("Sign out");
  await see("Signed out successfully.");
  await shot("logout");
  await btn("Forgot password?");
  await p.locator("[type=email]").fill(email);
  await btn("Send reset link");
  await see("Check your inbox");
  assert.equal(await p.locator("form input").count(), 0);
  assert.match(await p.locator("form").innerText(), /password reset link/i);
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
  await resetTab.close();
  await btn("Sign out");
  await see("Signed out successfully.");
  await p.locator("[type=email]").fill(email);
  await field("password", pass + "x");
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
