export async function api(action, values = {}, files = []) {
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
