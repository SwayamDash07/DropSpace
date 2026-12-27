import fs from "node:fs";
import { chromium } from "playwright-core";
const groups = [
  ["Signing in", "login|Sign-in page", "signin|Email and password entered"],
  [
    "Creating an account",
    "registration|Registration with a fictional profile",
    "verification|Confirmation link requested",
  ],
  [
    "Confirming an email",
    "confirmed|Original signup tab after confirmation",
    "empty-dashboard|First visit to the dashboard",
  ],
  [
    "Personal dashboard",
    "dashboard|Local demo with active transfers",
    "cloud|Hosted Supabase account",
  ],
  [
    "Filtering transfers",
    "sent|Sent bundles",
    "received|Files received from another device",
  ],
  [
    "Creating a drop",
    "new-drop|File and folder picker",
    "upload|Two files, a password and a download limit",
  ],
  [
    "Sharing by QR code",
    "share|Download link and QR code",
    "receive|Single-use upload request",
  ],
  [
    "Opening a protected link",
    "protected|Password required",
    "wrong-password|Wrong password rejected",
    "download|Individual files and ZIP",
  ],
  [
    "Sending from a phone",
    "mobile-receive|Upload request",
    "mobile-upload|Selected file",
    "mobile-delivered|Delivery confirmed",
  ],
  [
    "Managing access",
    "received-files|Incoming files ready for download",
    "delete-transfer|Delete files and revoke the link",
  ],
  [
    "Transfer history",
    "empty-history|Before any transfers have ended",
    "history|Deleted and expired records",
  ],
  [
    "Selecting records",
    "history-selection|Two records selected",
    "history-all|All records on the page selected",
  ],
  [
    "Permanent deletion",
    "history-single|Confirm deletion of one record",
    "history-confirm|Confirm deletion of selected records",
  ],
  [
    "After deletion",
    "history-after|Remaining records after bulk deletion",
    "logout|Signed out of the dashboard",
  ],
  [
    "Mobile views",
    "mobile-dashboard|Active transfers",
    "mobile-history|Transfer history",
    "revoked|Revoked guest link",
  ],
  [
    "Requesting a password reset",
    "forgot|Reset request",
    "reset-email|Waiting for the email link",
  ],
  [
    "Completing recovery",
    "reset|New password form",
    "reset-success|Original tab after the password change",
  ],
];
const cards: [string, ...string[][]][] = groups.map(([title, ...items]) => [
  title,
  ...items.map((x) => x.split("|")),
]);
const file = (name: string) =>
  name === "architecture" ? "architecture.svg" : name + ".png";
function image(name: string) {
  const data = fs.readFileSync("docs/" + file(name)).toString("base64");
  return (
    '<img src="data:image/' +
    (name === "architecture" ? "svg+xml" : "png") +
    ";base64," +
    data +
    '">'
  );
}
const browser = await chromium.launch({ channel: "chrome" });
const p = await browser.newPage();
async function pdf(name: string, pages: string[][]) {
  const css =
    "<style>@page{size:A4;margin:0}*{box-sizing:border-box}body{margin:0;color:#17274a;font:16px/1.45 Arial}section{width:210mm;height:296mm;padding:13mm 15mm;break-after:page;position:relative}section:last-child{break-after:auto}header,footer{color:#315be3;font:bold 13px Arial;letter-spacing:1px;border-bottom:1px solid #d0dcf4;padding-bottom:10px}footer{position:absolute;bottom:10mm;left:15mm;right:15mm;border:0;padding:0;display:flex;justify-content:space-between}h1{font-size:30px;letter-spacing:-1px;margin:16px 0}h2{font-size:20px;color:#264dbe}img{display:block;width:100%;max-height:388px;object-fit:contain;margin:10px auto 18px}figure{margin:0 auto 15px;text-align:center}figcaption{font-size:14px;font-weight:bold;color:#385078}.mobile{display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin-top:80px}.mobile img{max-height:none}.mobile figure{margin:0;min-width:0}.mobile figcaption{font-size:12px}.large img{max-height:460px}b,a{color:#2347ab}</style>";
  await p.setContent(
    css +
      pages
        .map(
          ([t, c], i) =>
            "<section><header>DROPSPACE &nbsp; / &nbsp; CLOUD COMPUTING &nbsp; / &nbsp; ACTIVITY 1</header><h1>" +
            t +
            "</h1><main>" +
            c +
            "</main><footer><span>Swayam &nbsp; / &nbsp; CC27</span><span>" +
            (i + 1) +
            " / " +
            pages.length +
            "</span></footer></section>",
        )
        .join(""),
  );
  await p.evaluate(async () =>
    Promise.all([...document.images].map((i) => i.decode())),
  );
  const bad = await p.evaluate(() =>
    [...document.querySelectorAll("section")]
      .map((s, i) =>
        s.querySelector("main")!.getBoundingClientRect().bottom >
        s.querySelector("footer")!.getBoundingClientRect().top
          ? i + 1
          : 0,
      )
      .filter(Boolean),
  );
  if (bad.length) throw Error("Overflow " + bad);
  await p.pdf({
    path: name + ".pdf",
    preferCSSPageSize: true,
    printBackground: true,
  });
}
await pdf(
  "DropSpace-Screenshots",
  cards.map(([t, ...items]) => [
    t,
    '<div class="' +
      (items.length === 3 ? "mobile" : "") +
      '">' +
      items
        .map(
          ([n, c]) =>
            "<figure><figcaption>" +
            c +
            "</figcaption>" +
            image(n) +
            "</figure>",
        )
        .join("") +
      "</div>",
  ]),
);
fs.writeFileSync(
  "docs/gallery.md",
  "# DropSpace screenshots\n\nThe walkthrough uses a fictional Swayam profile. QR codes illustrate local test links. The cloud dashboard uses Supabase.\n\n" +
    cards
      .map(
        ([t, ...items]) =>
          "## " +
          t +
          "\n\n" +
          items.map(([n, c]) => "[" + c + "](" + n + ".png)").join(" · "),
      )
      .join("\n\n") +
    "\n",
);
const lines = fs
  .readFileSync("docs/report.md", "utf8")
  .split(/\r?\n/)
  .filter(Boolean);
const pair = (a: string, b: string) => image(a) + image(b);
await pdf("DropSpace-Report", [
  [
    "DropSpace",
    lines[1] +
      '<div class="large">' +
      image("cloud") +
      '</div><h2>Personal dashboard</h2>Each user can share a bundle, receive files and manage their own transfers. The dashboard shows active links, downloads and storage usage.<p><b>Stack</b> &nbsp; Next.js, React, Tailwind CSS and Supabase</p><a href="https://dropspace-nu.vercel.app">Live application</a> &nbsp; / &nbsp; <a href="https://github.com/SwayamDash07/DropSpace">Source on GitHub</a>',
  ],
  [
    "Registration and verification",
    "The form validates the name, email address and password length. Supabase Auth stores the account and sends a confirmation link." +
      pair("registration", "verification"),
  ],
  [
    "Login and logout",
    "Signing in opens the dashboard. Signing out clears the session cookie." +
      pair("signin", "logout"),
  ],
  [
    "Password recovery",
    "The recovery link opens the new password form. Saving the password signs the user in." +
      pair("forgot", "reset"),
  ],
  [
    "QR sharing and receiving",
    "The first QR code shares a bundle. The second lets a guest upload files. These are local test links." +
      pair("share", "receive"),
  ],
  [
    "Transfer history",
    "History keeps details of deleted and expired transfers. The owner can permanently remove selected entries. Files cannot be restored from these records." +
      pair("history", "history-confirm"),
  ],
  [
    "System architecture",
    image("architecture") +
      lines.find((x) => x.startsWith("The browser")) +
      "<h2>Data retention</h2>After file removal, a database trigger writes a separate history record. It excludes passwords, archive contents and download links. Server queries restrict access to the owner.<h2>Testing</h2>The browser tests used a fictional Swayam account and Supabase-generated links. Expiry was simulated by backdating two local test transfers. The walkthrough uses a simulated inbox. It does not measure email delivery.",
  ],
  [
    "Serving 10,000 concurrent users",
    lines
      .slice(lines.findIndex((x) => x.startsWith("The first bottleneck")))
      .map((x) => "<p>" + x.replace(/\*\*(.*?)\*\*/g, "<b>$1</b>") + "</p>")
      .join(""),
  ],
]);
await browser.close();
