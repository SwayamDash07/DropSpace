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
  page.setDefaultTimeout(15000);
  page.on("pageerror", (e) => console.log(e.message));
}
const base = "http://127.0.0.1:3000";
const btn = (name: string, page = p) =>
  page.getByRole("button", { name, exact: true }).click();
const field = (name: string, value: string, page = p) =>
  page.locator('[name="' + name + '"]').fill(value);
const see = (text: string, page = p) => (
  console.log(text),
  page.getByText(text, { exact: true }).first().waitFor()
);
const shot = async (name: string, page = p) => {
  await page.waitForTimeout(180);
  if (name === "dashboard")
    await page.screenshot({ path: "docs/cloud.png", fullPage: true });
};
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
const pass = randomBytes(14).toString("hex");
const env = process.env;
const client = createClient(env.SUPABASE_URL!, env.SUPABASE_SECRET_KEY!);
const admin = client.auth.admin;
const email = "swayam" + Date.now() + "@example.com";
let uid;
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
  const { data, error } = await admin.generateLink({
    type: "signup",
    email,
    password: pass,
    options: { data: { name: "Swayam" } },
  });
  if (error) throw error;
  uid = data.user.id;
  const waiting = await p.context().newPage();
  await waiting.goto(base);
  await btn("Create account", waiting);
  await waiting.locator("[type=email]").fill(email);
  await field("name", "Swayam", waiting);
  await field("password", pass, waiting);
  await waiting.route("**/api", (route) =>
    route.request().postData()?.includes("register")
      ? route.fulfill({ json: { page: "verify" } })
      : route.continue(),
  );
  await btn("Create account", waiting);
  await see("Check your inbox", waiting);
  const confirmation = await p.request.get(data.properties.action_link, {
    maxRedirects: 0,
  });
  const redirect = new URL(confirmation.headers().location);
  await p.goto("about:blank");
  await p.goto(base + "/" + redirect.hash);
  await see("Hi, Swayam");
  await see("Successfully signed in.", waiting);
  await see("You may close this page.", waiting);
  await waiting.close();
  await btn("New drop");
  await send([sample("Workshop schedule.csv"), sample("Reading list.txt")]);
  await field("password", pass);
  await btn("Create link");
  const first = await link();
  await btn("Close");
  await q.goto(first);
  await see("Protected drop", q);
  await q.locator("input").fill("wrongpass");
  await btn("Unlock files", q);
  await see("Incorrect password.", q);
  await q.locator("input").fill(pass);
  await btn("Unlock files", q);
  await see("Download ZIP", q);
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
  await p.getByRole("dialog").waitFor({ state: "hidden" });
  await see("Lab observations.csv");
  await q.goto(first);
  await see("This link has expired or been revoked.", q);
  await btn("History");
  await see("Deleted");
  await p.locator(".past input").first().check();
  await btn("Delete selected");
  await btn("Delete permanently");
  await see("No history yet");
  await btn("All");
  await see("Lab observations.csv");
  await btn("Sign out");
  await see("Signed out successfully.");
  console.log("Transfers passed");
  const recovery = await admin.generateLink({ type: "recovery", email });
  if (recovery.error) throw recovery.error;
  const resetTab = await context.newPage();
  await resetTab.goto(base);
  await btn("Forgot password?", resetTab);
  await resetTab.locator("[type=email]").fill(email);
  await resetTab.route("**/api", (route) =>
    route.request().postData()?.includes("forgot")
      ? route.fulfill({ json: { page: "reset" } })
      : route.continue(),
  );
  await btn("Send reset link", resetTab);
  await see("Check your inbox", resetTab);
  const response = await p.request.get(recovery.data.properties.action_link, {
    maxRedirects: 0,
  });
  await p.goto("about:blank");
  await p.goto(base + "/" + new URL(response.headers().location).hash);
  await see("Reset password");
  await field("password", pass + "x");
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
  console.log("Recovery passed");
} catch (error) {
  const e = error as Error & { status?: number; code?: string };
  console.log(
    e.name,
    e.status,
    e.code,
    e.stack?.match(/cloud.mts:\d+/)?.[0],
    await p.getByRole("alert").allTextContents(),
    await q.getByRole("alert").allTextContents(),
  );
  process.exitCode = 1;
} finally {
  await browser.close();
  if (uid) {
    const { data } = await client
      .from("drops")
      .select("id,size")
      .eq("owner", uid);
    const ids = data!.filter((d) => d.size).map((d) => d.id);
    if (ids.length) await client.storage.from("drops").remove(ids);
    await client.from("drops").delete().eq("owner", uid);
    const result = await admin.deleteUser(uid);
    console.log("Temporary account removed", !result.error);
  }
}
