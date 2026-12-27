import type { Stored, Past } from "./types";
import fs from "node:fs";
import { local, client, unwrap, token, check } from "./core";
import { createHash } from "node:crypto";
import { read, save } from "./demo";
const table = () => client(true).from("drops");
const bucket = () => client(true).storage.from("drops");
function stagingPath(scope: string, part: string) {
  return (
    "staging/" +
    createHash("sha256")
      .update(scope + ":" + part)
      .digest("hex")
  );
}
export async function stage(scope: string) {
  if (local) return { local: true };
  const part = token();
  const { signedUrl } = unwrap(
    await bucket().createSignedUploadUrl(stagingPath(scope, part)),
  );
  return { part, url: signedUrl };
}
export async function stagedFiles(
  scope: string,
  part: string,
  manifest: string,
) {
  check(!local && /^[a-f0-9]{48}$/.test(part), "Invalid upload.");
  const path = stagingPath(scope, part);
  const blob = unwrap(await bucket().download(path));
  unwrap(await bucket().remove([path]));
  const entries = JSON.parse(manifest);
  check(
    Array.isArray(entries) &&
      entries.length <= 100 &&
      entries.every(
        (e) =>
          Number.isSafeInteger(e.size) &&
          e.size >= 0 &&
          typeof e.name === "string" &&
          e.name.length <= 255,
      ) &&
      entries.reduce((n, e) => n + e.size, 0) === blob.size,
    "Invalid file sizes.",
  );
  let offset = 0;
  return entries.map(({ size, name }) => {
    const file = new File([blob.slice(offset, offset + size)], name);
    offset += size;
    return file;
  });
}
export async function purgeStaging() {
  if (local) return;
  const pending = unwrap(
    await bucket().list("staging", {
      limit: 1000,
      sortBy: { column: "created_at", order: "asc" },
    }),
  );
  const stale = pending.filter(
    (f) => Date.parse(f.created_at!) < Date.now() - 10800000,
  );
  if (stale.length)
    unwrap(await bucket().remove(stale.map((f) => "staging/" + f.name)));
}
const file = (id: string) => "data/files/" + id;
export async function list(owner: string): Promise<Stored[]> {
  return local
    ? read().drops.filter((d) => d.owner === owner)
    : unwrap(
        await table()
          .select()
          .eq("owner", owner)
          .order("created", { ascending: false }),
      );
}
export async function find(id: string): Promise<Stored | null | undefined> {
  return local
    ? read().drops.find((d) => d.id === id)
    : unwrap(await table().select().eq("id", id).maybeSingle());
}
export async function store(drop: Stored, bytes?: Buffer) {
  if (local) {
    const db = read();
    if (drop.invite && db.drops.some((d) => d.invite === drop.invite))
      throw Error("Already received");
    if (bytes) fs.writeFileSync(file(drop.id), bytes);
    db.drops.unshift(drop);
    save(db);
    return;
  }
  if (bytes)
    unwrap(
      await bucket().upload(drop.id, bytes, {
        contentType: "application/octet-stream",
      }),
    );
  try {
    unwrap(await table().insert(drop));
  } catch (error) {
    await bucket().remove([drop.id]);
    throw error;
  }
}
export async function remove(id: string) {
  if (local) {
    const db = read();
    fs.rmSync(file(id), { force: true });
    const row = db.drops.find((d) => d.id === id)!;
    if (row?.size) {
      const expired = Date.parse(row.expires) <= Date.now();
      db.history ??= [];
      db.history.unshift({
        id: token(),
        owner: row.owner,
        name: row.name,
        size: row.size,
        downloads: row.downloads,
        received: !!row.invite,
        reason: expired ? "Expired" : "Deleted",
        ended: expired ? row.expires : new Date().toISOString(),
      });
    }
    db.drops = db.drops.filter((d) => d.id !== id);
    save(db);
    return;
  }
  if ((await find(id))?.size) unwrap(await bucket().remove([id]));
  unwrap(await table().delete().eq("id", id));
}
export async function historyFor(owner: string, offset: number) {
  check(Number.isSafeInteger(offset) && offset >= 0, "Invalid page.");
  const rows = local
    ? (read().history || [])
        .filter((d) => d.owner === owner)
        .sort((a, b) => b.ended.localeCompare(a.ended))
        .slice(offset, offset + 51)
    : unwrap(
        await client(true)
          .from("transfer_history")
          .select("id,name,size,downloads,received,reason,ended")
          .eq("owner", owner)
          .order("ended", { ascending: false })
          .order("id")
          .range(offset, offset + 50),
      );
  return {
    items: (rows as Past[]).slice(0, 50).map(({ owner, ...row }) => row),
    more: rows.length > 50,
  };
}
export async function forget(owner: string, ids: string[]) {
  check(
    ids.length > 0 &&
      ids.length <= 50 &&
      ids.every((id) => /^[a-f0-9-]{36,48}$/.test(id)),
    "Choose up to 50 entries.",
  );
  if (local) {
    const db = read();
    db.history = (db.history || []).filter(
      (d) => d.owner !== owner || !ids.includes(d.id),
    );
    save(db);
    return;
  }
  unwrap(
    await client(true)
      .from("transfer_history")
      .delete()
      .eq("owner", owner)
      .in("id", ids),
  );
}
export async function cleanup() {
  const now = new Date().toISOString();
  const rows = local
    ? read().drops.filter((d) => d.expires <= now)
    : unwrap(await table().select("id").lte("expires", now).limit(50));
  for (const row of rows) await remove(row.id);
}
export async function download(id: string, downloads: number) {
  if (local) {
    const db = read();
    const bytes = fs.readFileSync(file(id));
    const row = db.drops.find((d) => d.id === id)!;
    if (row.downloads !== downloads) return null;
    row.downloads++;
    save(db);
    return bytes;
  }
  const blob = unwrap(await bucket().download(id));
  if (
    !unwrap(
      await table()
        .update({ downloads: downloads + 1 })
        .eq("id", id)
        .eq("downloads", downloads)
        .select(),
    ).length
  )
    return null;
  return blob;
}
