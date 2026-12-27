import type { Screen, Archive, Receipt, Drop } from "../lib/types";
type Values = Record<string, FormDataEntryValue | number | null | undefined>;
type Responses = {
  home: Screen;
  session: { email?: string };
  history: Archive;
  receive: { id: string };
  stage: { local: true } | { local?: false; url: string; part: string };
  download: Blob;
  open: Receipt;
  request: Receipt;
  upload: { drop: Drop };
  deliver: { sent: true; drop?: never };
  register: { page: "verify" };
  forgot: { page: "reset" };
  login: { page: "home" };
  recover: { page: "home" };
  resend: { page: "verify" };
  confirm: { page: "home" };
  logout: { page: "login" };
  forget: { ok: true };
  revoke: { ok: true };
};
export function api<K extends keyof Responses>(
  action: K,
  values?: Values,
  files?: File[],
): Promise<Responses[K]>;
export async function api(
  action: string,
  values: Values = {},
  files: File[] = [],
): Promise<unknown> {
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
  for (const [key, value] of Object.entries(values))
    body.set(key, value as FormDataEntryValue);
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
