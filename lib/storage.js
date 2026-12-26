import fs from "node:fs";
import { local, client, unwrap } from "./core";
import { read, save } from "./demo";
const table = () => client(true).from("drops");
const bucket = () => client(true).storage.from("drops");
const file = (id) => "data/files/" + id;
export async function list(owner) {
  return local
    ? read().drops.filter((d) => d.owner === owner)
    : unwrap(
        await table()
          .select()
          .eq("owner", owner)
          .order("created", { ascending: false }),
      );
}
export async function find(id) {
  return local
    ? read().drops.find((d) => d.id === id)
    : unwrap(await table().select().eq("id", id).maybeSingle());
}
export async function store(drop, bytes) {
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
export async function remove(id) {
  if (local) {
    const db = read();
    fs.rmSync(file(id), { force: true });
    db.drops = db.drops.filter((d) => d.id !== id);
    save(db);
    return;
  }
  if ((await find(id))?.size) unwrap(await bucket().remove([id]));
  unwrap(await table().delete().eq("id", id));
}
export async function cleanup() {
  const now = new Date().toISOString();
  const rows = local
    ? read().drops.filter((d) => d.expires <= now)
    : unwrap(await table().select("id").lte("expires", now).limit(50));
  for (const row of rows) await remove(row.id);
}
export async function download(id, downloads) {
  if (local) {
    const db = read();
    const bytes = fs.readFileSync(file(id));
    const row = db.drops.find((d) => d.id === id);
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
