export async function api(action, values = {}, files = []) {
  if (files.reduce((sum, file) => sum + file.size, 0) > 4 * 1024 * 1024) {
    if (files.length > 100) throw Error("Choose up to 100 files.");
    const ticket = await api("stage", {
      id: action === "deliver" ? values.id : "",
    });
    if (!ticket.local) {
      const upload = await fetch(ticket.url, {
        method: "PUT",
        body: new Blob(files, { type: "application/octet-stream" }),
      });
      if (!upload.ok) throw Error("Upload failed. Please retry.");
      values = {
        ...values,
        part: ticket.part,
        manifest: JSON.stringify(
          files.map(({ name, size }) => ({ name, size })),
        ),
      };
      files = [];
    }
  }
  const body = new FormData();
  body.set("action", action);
  for (const [key, value] of Object.entries(values)) body.set(key, value);
  for (const f of files) body.append("file", f);
  const res = await fetch("/api", {
    method: "POST",
    headers: { "x-drop": "1" },
    body,
  });
  if (res.headers.get("content-type")?.includes("octet-stream"))
    return res.blob();
  const data = await res.json();
  if (!res.ok) throw Error(data.error);
  return data;
}
