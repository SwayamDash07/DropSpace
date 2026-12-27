# DropSpace

Share a folder with one temporary link, or scan a QR code to send files back to another device. Guests can upload or download without creating an account.

**Next.js 16 / TypeScript / React 19 / Tailwind CSS / Supabase**

[Live app](https://dropspace-nu.vercel.app) · [Quick start](#quick-start) · [Cloud architecture](#cloud-architecture) · [Supabase setup](#use-supabase) · [Screenshots and test results](docs/report.md)

![DropSpace dashboard showing sent and received files, active links and storage usage](docs/cloud.png)

## Two ways to transfer files

| Send a drop | Receive files |
| --- | --- |
| Select files or a folder. Choose an expiry, an optional password and a download limit. Share one link or QR code. | Open **Receive files** and scan the QR code on another device. The sender picks files and the bundle appears in your dashboard. |
| [Upload options](docs/upload.png) · [Sharing dialog](docs/share.png) | [Receive request](docs/receive.png) · [Mobile download](docs/download.png) |

Recipients can download individual files or the whole ZIP. The owner can revoke access from the dashboard. Each transfer supports **100 files and 40 MB total**.

## Cloud architecture

![The React client calls the Next.js API, which uses Supabase Auth, PostgreSQL and private object storage](docs/architecture.svg)

1. **Identity.** Supabase Auth verifies the email address. Next.js stores the session in an HTTP-only cookie.
2. **Upload.** Bundles over 4 MB use a signed upload to private staging storage. The server bundles files into a ZIP in a private Supabase Storage bucket. PostgreSQL holds the file list, owner, expiry, download count and optional password hash.
3. **Download.** The API checks the link, expiry, password and remaining downloads before returning a file. The browser never receives the server secret.
4. **Expiry.** The API rejects expired links immediately. Dashboard visits and an optional scheduled job remove expired archives.

### Scaling to 10,000 concurrent users

The current server builds ZIPs in memory. At 1,000 simultaneous 40 MB uploads, the input alone would occupy about 40 GB. The proposed design moves file traffic to object storage and ZIP creation to background workers.

```mermaid
flowchart LR
    Browser[Browser] --> LB[Load balancer]
    LB --> API[Next.js instances]
    API --> Auth[Supabase Auth]
    API --> DB[(PostgreSQL)]
    API --> Queue[Job queue]
    Queue --> Workers[ZIP and cleanup workers]
    Workers --> Bucket[(Private storage)]
    Browser <-->|Short-lived signed URLs| Bucket
```

[Read the scaling plan and load-test proposal](docs/report.md#serving-10000-concurrent-users)

## Quick start

Use Node.js 24 and npm. In PowerShell, run these commands from the project folder on a fresh checkout.

```powershell
git clone https://github.com/SwayamDash07/DropSpace.git
cd DropSpace
npm.cmd ci
Set-Content .env.local 'DROPSPACE_DEMO=true' -Encoding ascii
npm.cmd run dev
```

Open [localhost](http://localhost:3000). Register a fictitious account such as `swayam@example.test`. Read the latest verification or recovery link with `Get-Content data/mail.txt`. Open the link and sign in.

Demo mode stores records in `data/demo.json`, archives in `data/files` and the latest simulated email in `data/mail.txt`. Use this single-process mode for local testing only. It sends no external email. Keep the data directory and environment files private.

## Use Supabase

1. Create a fresh Supabase project. Run [setup.sql](supabase/setup.sql) once in its SQL editor. It creates the drops table and a private bucket. Supabase Auth manages account records.
2. Enable email and password sign-in with email confirmation. Set the Confirm signup email body to [confirmation.html](supabase/confirmation.html) so users receive a confirmation link. Keep the default recovery link and set the Site URL to `http://localhost:3000` for local testing. Configure email delivery to a mailbox you control or a test SMTP inbox. Use a fictional profile.
3. Copy [.env.example](.env.example) to `.env.local`. Leave demo mode false. Enter the project URL, publishable key and secret key. Keep the secret key on the server. Set a separate random value for CRON_SECRET.
4. Restart Next.js. Register a new account and test both emails. Local accounts are separate. For production use HTTPS and set the Supabase Site URL to the deployed origin. Vercel runs daily cleanup at 02:00 UTC using the configured CRON_SECRET. Run `npm run build` followed by `npm start`.
5. Schedule a GET to `/api` with the header `Authorization: Bearer <CRON_SECRET>` every few minutes to purge expired objects even when idle. Each run handles up to 50 cloud records. Signed-in dashboard loads also run cleanup. Access stops at expiry even before physical removal.

## Transfer history

Open **History** beside Sent and Received to see [deleted and expired transfers](docs/history.png). Select records individually or select the current page, then confirm **Delete permanently**. This only clears the selected records. The underlying files cannot be restored. See the [screenshot gallery](docs/gallery.md).

## Transfer rules

* **New drop** accepts up to 100 files totalling 40 MB. Folder selection flattens paths, so filenames must be unique. Choose one hour, one day or one week. A password and download limit are optional. Send the password separately.
* **Receive files** displays a one-hour upload request. Keep the dialog open until delivery. An incoming bundle lasts 24 hours. Close the dialog to cancel a pending request.
* **Manage** shows current transfers. Each file or ZIP request counts as one download. Deleting a transfer removes its archive and invalidates its link.
* QR codes use the address in the browser. For a phone, open the site at an address both devices can reach. A loopback link works only on the original computer. Use a second private browser window for a local demonstration.

## Test and documentation

The [assignment report](docs/report.md) includes screenshots, the architecture diagram and the design for 10,000 concurrent users.

To reproduce the browser test with Chrome installed, start the local demo production build using `npm run build` and `npm start -- -H 127.0.0.1 -p 3100`. In another terminal run `node scripts/test.mts`. This creates a fictional account, exercises two browser contexts and replaces the screenshots.

| Path | Responsibility |
| --- | --- |
| app | React screens, Tailwind styles and API route |
| lib/auth.ts | Supabase account flows and session cookies |
| lib/storage.ts | Transfer metadata, private archives and cleanup |
| lib/demo.ts | Local account simulation |
| supabase | Database and bucket setup |
| scripts | Chrome integration test |
| docs | Report and evidence |


## Hosted integration test

With the cloud server running at http://127.0.0.1:3000, run `node --env-file=.env.local scripts/cloud.mts` from the project directory. Use a dedicated test project. The script creates a temporary fictional account, generates tokens through the Supabase admin API, checks protected file transfers and recovery, and removes its test records. The [cloud dashboard](docs/cloud.png) was captured during this run. No email is sent by this test.

For a live inbox demonstration with the default Supabase mail service, use an email belonging to a project team member. Configure custom SMTP before opening registration to other addresses.
