# DropSpace | Cloud Computing Activity 1

A student can share a lab submission with a classmate by sending one link. The classmate can download a specific file or the whole ZIP without creating an account. Receive mode reverses the flow so a student can upload from a phone without signing in on that device.

## System architecture

![Cloud architecture](architecture.svg)

The browser submits forms to a Next.js route. In cloud mode Supabase Auth stores users, verifies email links and handles password recovery. The server checks the session before creating or deleting transfers. It stores a random transfer ID, owner, filenames, expiry, optional password hash and download count in PostgreSQL. A private bucket holds the ZIP. Browser clients have no direct table access. The API checks link validity, password and download allowance before returning bytes.

## Transfer history

Deleted and expired bundles leave a record in PostgreSQL. The History tab shows the file name, size, direction, download count, end time and reason. Each user can permanently delete one or more of their own records. Expired links cannot download files. The local test moved two fictional expiry times into the past to exercise cleanup.

## Evidence

The [cloud dashboard](cloud.png) shows a local Next.js production build connected to hosted Supabase. The cloud test used a fictitious account and Supabase-generated verification and recovery tokens. It verified signup confirmation, login, password recovery, a second login, private storage, guest transfers and revocation. The temporary account and archives were removed after testing. The walkthrough screenshots below use the same interface in demo mode with a simulated mailbox. External email delivery was not tested.

| Requirement | Evidence |
| --- | --- |
| Registration and storage | [Registration](registration.png) with required name, email format and minimum password length. Account details persist across sign-ins. |
| Login and logout | [Signed-in dashboard](dashboard.png) and [signed-out screen](logout.png) |
| Email verification and recovery | [Confirmation link](verification.png) and [password reset](reset.png) |
| Personalised dashboard | [Swayam's transfers](dashboard.png) with current storage and download counts |
| File sharing | [Upload settings](upload.png), [share link](share.png), [receive request](receive.png) and [mobile download](download.png) |

The Chrome test used separate sender and guest sessions. It rejected an incorrect link password, checked both ZIP entries and compared an individual download with its source. It also tested a guest upload, link revocation and sign-in with a replacement password.

## Serving 10,000 concurrent users

The first bottleneck is file handling. The current API buffers files and assembles ZIPs in memory. If 1,000 people each upload 40 MB at once, the raw data alone occupies about 40 GB. Archive creation requires additional memory. Also, 10,000 open receive dialogs polling every three seconds could generate about 3,333 requests per second before any uploads.

1. **Move file traffic to object storage.** After checking access, issue short-lived signed upload and download URLs. Use resumable transfers for large files. Queue ZIP creation on separate workers and reuse the archive. Keep signed URL lifetimes short because a URL already issued may remain valid after revocation.
2. **Scale the API horizontally.** Put stateless Next.js instances behind a cloud load balancer. Scale on request latency and CPU. Serve static assets through a CDN. Replace repeated dashboard polling with private event notifications for the relevant transfer.
3. **Protect database capacity.** Pool connections, paginate by owner and creation time, and keep the expiry index for cleanup. Make download reservations atomic. Move cleanup out of dashboard requests into scheduled workers with retries.
4. **Control abuse and cost.** Apply user storage quotas and request limits for upload, password and email endpoints. Monitor storage growth, network egress, error rates and job backlog. Configure backups and test recovery.
5. **Verify capacity.** Increase simulated traffic in stages to 10,000 active sessions with a realistic mix of idle users, uploads and downloads. Measure the 95th percentile of API latency, failed transfers, memory use and database saturation. Tune instance counts and service quotas from these measurements.

Cloud computing lets file storage, application servers and workers grow independently during submission deadlines and scale down afterwards. The 10,000-user design is a proposal. The local browser test does not establish that capacity.
