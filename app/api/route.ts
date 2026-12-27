import type { NextRequest } from "next/server";
import type { Stored, Identity, Entry } from "../../lib/types";
import JSZip from "jszip";
import { account } from "../../lib/auth";
import { local, token, hash, matches, check, InputError } from "../../lib/core";
import {
  cleanup,
  historyFor,
  forget,
  stage,
  stagedFiles,
  purgeStaging,
  store,
  find,
  list,
  remove,
  download,
} from "../../lib/storage";

const json = (data: unknown) =>
  Response.json(data, { headers: { "Cache-Control": "no-store" } });
const active = (d: Stored | null | undefined): d is Stored =>
  d! && Date.parse(d.expires) > Date.now();
const view = ({ owner, secret, ...d }: Stored) => ({ ...d, locked: !!secret });
const max = 40 * 1024 * 1024;
const expiry = (hours: number) =>
  new Date(Date.now() + hours * 3600000).toISOString();

export async function GET(req: NextRequest) {
  if (
    !process.env.CRON_SECRET ||
    req.headers.get("authorization") !== "Bearer " + process.env.CRON_SECRET
  )
    return new Response(null, { status: 403 });
  await cleanup();
  await purgeStaging();
  return json({ ok: true });
}
async function bundle(form: FormData, user: Identity | null, invite?: Stored) {
  const files = form.has("part")
    ? await stagedFiles(
        invite?.id || user!.id,
        form.get("part") as string,
        form.get("manifest") as string,
      )
    : (form.getAll("file") as File[]);
  const size = files.reduce((n, f) => n + f.size, 0);
  check(
    size > 0 && size <= max && files.length <= 100,
    "Choose up to 100 files totalling 40 MB or less.",
  );
  const password = invite ? "" : (form.get("password") as string) || "";
  check(
    !password || (password.length >= 6 && password.length <= 128),
    "Use 6 to 128 characters for the password.",
  );
  const hours = invite ? 24 : Number(form.get("hours"));
  const cap = invite ? 0 : Number(form.get("cap"));
  check(
    [1, 24, 168].includes(hours) && [0, 1, 5, 10].includes(cap),
    "Invalid link settings.",
  );
  const zip = new JSZip();
  const entries: Entry[] = [];
  for (const f of files) {
    const name = f.name.replace(/[\\/:*?"<>|\x00-\x1f]/g, "_");
    check(
      name &&
        ![".", ".."].includes(name) &&
        !entries.some((e) => e.name.toLowerCase() === name.toLowerCase()),
      "Use unique filenames for each file.",
    );
    zip.file(name, await f.arrayBuffer());
    entries.push({ name, size: f.size });
  }
  const drop = {
    id: token(),
    owner: invite?.owner || user!.id,
    invite: invite?.id || null,
    files: entries,
    size,
    downloads: 0,
    cap,
    secret: password ? await hash(password) : null,
    expires: expiry(hours),
    name:
      files.length === 1
        ? entries[0].name
        : entries[0].name + " + " + (files.length - 1) + " more",
  };
  const bytes = await zip.generateAsync({ type: "nodebuffer" });
  if (invite) check(active(await find(invite.id)), "Request closed.");
  await store(drop, bytes);
  if (invite) {
    await remove(invite.id);
    return json({ sent: true });
  }
  return json({ drop: view(drop) });
}
export async function POST(req: NextRequest) {
  try {
    check(req.headers.get("x-drop") === "1", "Invalid request.");
    check(
      Number(req.headers.get("content-length")) < max + 1024 * 1024,
      "Upload exceeds 40 MB.",
    );
    const form = await req.formData();
    const {
      action,
      id,
      password = "",
      index,
    } = Object.fromEntries(form) as Record<string, string>;
    if (action === "stage") {
      if (id) {
        const invite = await find(id);
        check(active(invite) && !invite.size, "Request unavailable.");
        return json(await stage(invite.id));
      }
      const owner = await account();
      check(owner, "Sign in again to continue.");
      return json(await stage(owner.id));
    }
    if (action === "session") {
      const current = await account();
      return json({ email: current?.email });
    }
    if (
      [
        "register",
        "recover",
        "confirm",
        "forgot",
        "login",
        "resend",
        "logout",
      ].includes(action)
    )
      return json(
        await account(action, {
          ...(Object.fromEntries(form) as Record<string, string>),
          origin: req.nextUrl.origin,
        }),
      );
    if (["open", "download", "deliver", "request"].includes(action)) {
      check(/^[a-f0-9]{48}$/.test(id), "Invalid link.");
      const d = await find(id);
      check(active(d), "This link has expired or been revoked.");
      if (action === "request" || action === "deliver") {
        check(!d.size, "Request unavailable.");
        return action === "request"
          ? json({ ready: true })
          : await bundle(form, null, d);
      }
      check(d.size && (!d.cap || d.downloads < d.cap), "Download unavailable.");
      if (d.secret && !password) return json({ locked: true });
      check(
        !d.secret ||
          (password.length <= 128 && (await matches(password, d.secret))),
        "Incorrect password.",
      );
      if (action === "open") return json({ drop: view(d) });
      check(
        index === "all" ||
          (/^\d+$/.test(index) && d.files![index as `${number}`]),
        "File unavailable.",
      );
      const bytes = await download(id, d.downloads);
      check(bytes, "Please try again.");
      const data =
        index === "all"
          ? bytes
          : await (
              await JSZip.loadAsync(
                Buffer.isBuffer(bytes) ? bytes : await bytes.arrayBuffer(),
              )
            )
              .file(d.files![index as `${number}`].name)!
              .async("nodebuffer");
      return new Response(
        (data instanceof Blob ? data : new Blob([data as BlobPart])).stream(),
        {
          headers: {
            "Content-Type": "application/octet-stream",
            "Content-Disposition": "attachment",
            "Cache-Control": "no-store",
          },
        },
      );
    }
    const user = await account();
    if (action === "home") {
      if (!user) return json({ page: "login", local });
      await cleanup();
      return json({
        local,
        name: user.name || user.email,
        email: user.email,
        drops: (await list(user.id)).filter(active).map(view),
      });
    }
    check(user, "Sign in again to continue.");
    if (action === "history")
      return json(await historyFor(user.id, Number(form.get("offset"))));
    if (action === "forget") {
      await forget(user.id, String(id).split(","));
      return json({ ok: true });
    }
    if (action === "receive") {
      const id = token();
      await store({
        id,
        owner: user.id,
        size: 0,
        name: "File request",
        expires: expiry(1),
        downloads: 0,
      });
      return json({ id });
    }
    if (action === "upload") return await bundle(form, user);
    if (action === "revoke") {
      check((await find(id))?.owner === user.id, "Link unavailable.");
      await remove(id);
      return json({ ok: true });
    }
    throw new InputError("Unknown action.");
  } catch (e) {
    return Response.json(
      {
        error:
          e instanceof InputError
            ? e.message
            : "Request failed. Check your server settings or try again.",
      },
      { status: 400 },
    );
  }
}
