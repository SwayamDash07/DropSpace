import type { Props, Drop, Receipt } from "../lib/types";

import { useState, useEffect } from "react";
import {
  Download,
  Link2,
  CloudUpload,
  X,
  Image,
  FileText,
  FileArchive,
  LockKeyhole,
} from "lucide-react";
import { api } from "./apiClient";

export const size = (n: number) =>
  n >= 1048576
    ? (n / 1048576).toFixed(1) + " MB"
    : Math.max(1, Math.ceil(n / 1024)) + " KB";
export function Icon({ name }: { name: string }) {
  const img = /\.(png|jpeg|jpg|webp)$/i.test(name);
  const archive = /\.zip/i.test(name);
  const Glyph = img ? Image : archive ? FileArchive : FileText;
  return (
    <span className={"tile " + (img ? "violet" : archive ? "gold" : "")}>
      <Glyph />
    </span>
  );
}
export function Upload({
  run,
  invite,
  done,
}: Pick<Props, "run"> &
  (
    | { invite?: undefined; done: (drop: Drop) => Promise<void> }
    | { invite: string; done: () => void }
  )) {
  const [files, set] = useState<File[]>([]);
  function add(items: FileList) {
    set([...files, ...Array.from(items)]);
  }
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    run(async () => {
      if (!files.length) throw Error("Choose at least one file.");
      if (files.reduce((n, f) => n + f.size, 0) > 41943040)
        throw Error("Upload exceeds 40 MB.");
      const result = await api(
        invite ? "deliver" : "upload",
        { ...fields, id: invite || "" },
        files,
      );
      await done(result.drop!);
    });
  }
  return (
    <form onSubmit={submit}>
      <h2>{invite ? "Send files" : "New drop"}</h2>
      <p>
        {invite
          ? "Only send files to someone you trust."
          : "Create one link for all your files."}
      </p>
      <div
        className="picker"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          add(e.dataTransfer.files);
        }}
      >
        <CloudUpload size={34} />
        <strong>Drop files here</strong>
        <div className="flex gap-4">
          <label>
            Choose files
            <input
              type="file"
              multiple
              hidden
              onChange={(e) => {
                add(e.target.files!);
                e.target.value = "";
              }}
            />
          </label>
          <label>
            Choose folder
            <input
              type="file"
              webkitdirectory=""
              multiple
              hidden
              onChange={(e) => {
                add(e.target.files!);
                e.target.value = "";
              }}
            />
          </label>
        </div>
        <small>Up to 100 files, 40 MB total</small>
      </div>
      <div className="max-h-36 overflow-auto">
        {files.map((file, i) => (
          <div className="row" key={i}>
            <span className="truncate flex-1">{file.name}</span>
            {size(file.size)}
            <button
              type="button"
              className="plain"
              aria-label="Remove file"
              onClick={() => set(files.filter((_, j) => i !== j))}
            >
              <X />
            </button>
          </div>
        ))}
      </div>
      {!invite && (
        <>
          <div className="grid grid-cols-2 gap-4">
            <label>
              Expires after
              <select name="hours" defaultValue="24">
                <option value="1">1 hour</option>
                <option value="24">24 hours</option>
                <option value="168">7 days</option>
              </select>
            </label>
            <label>
              Download limit
              <select name="cap">
                <option value="0">Unlimited</option>
                <option>1</option>
                <option>5</option>
                <option>10</option>
              </select>
            </label>
          </div>
          <label>
            Link password (optional)
            <input
              type="password"
              name="password"
              minLength={6}
              placeholder="At least 6 characters"
            />
          </label>
        </>
      )}
      <button className="mt-6 w-full">
        <Link2 />
        {invite ? "Send files" : "Create link"}
      </button>
    </form>
  );
}
export function Downloads({
  drop,
  run,
  password = "",
  home,
}: Pick<Props, "run"> & {
  drop: Drop;
  password?: string;
  home?: () => unknown;
}) {
  function get(index: number | "all") {
    run(async () => {
      const blob = await api("download", { id: drop.id, index, password });
      if (!(blob instanceof Blob)) throw Error("Password required.");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = index === "all" ? "DropSpace.zip" : drop.files![index].name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      if (home) await home();
    });
  }
  return (
    <>
      <h2>
        {drop.files!.length === 1
          ? "Your file is ready"
          : "Your files are ready"}
      </h2>
      <p>
        {drop.files!.length} {drop.files!.length === 1 ? "file" : "files"} ·{" "}
        {size(drop.size)}
        {drop.cap
          ? " · " + (drop.cap - drop.downloads) + " downloads left"
          : ""}
      </p>
      <div className="my-5 max-h-64 overflow-auto">
        {drop.files!.map((f, i) => (
          <div className="row" key={i}>
            <Icon name={f.name} />
            <b className="flex-1 truncate">{f.name}</b>
            <small>{size(f.size)}</small>
            <button
              className="plain"
              aria-label={"Download " + f.name}
              onClick={() => get(i)}
            >
              <Download />
            </button>
          </div>
        ))}
      </div>
      <button className="w-full" onClick={() => get("all")}>
        <Download />
        Download ZIP
      </button>
    </>
  );
}
export function Recipient({ user, run }: Props) {
  const [result, set] = useState<Receipt>({}),
    [password, unlock] = useState("");
  const id = user.link!;
  useEffect(() => {
    run(async () => {
      try {
        set(await api(user.receive ? "request" : "open", { id }));
      } catch (error) {
        set({ unavailable: (error as Error).message });
      }
    });
  }, []);
  return (
    <section className="card panel">
      {result.unavailable ? (
        <div role="alert">
          <h2>Transfer unavailable</h2>
          <p>{result.unavailable}</p>
          <p>Ask the sender for a new link.</p>
        </div>
      ) : result.ready ? (
        <Upload run={run} invite={id} done={() => set({ sent: true })} />
      ) : result.sent ? (
        <h2>Files delivered</h2>
      ) : result.locked ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => set(await api("open", { id, password })));
          }}
        >
          <LockKeyhole />
          <h2>Protected drop</h2>
          <label>
            Link password
            <input
              value={password}
              onChange={(e) => unlock(e.target.value)}
              type="password"
              required
            />
          </label>
          <button className="mt-5">Unlock files</button>
        </form>
      ) : result.drop ? (
        <Downloads
          run={run}
          drop={result.drop}
          password={password}
          home={() =>
            set({
              ...result,
              drop: { ...result.drop!, downloads: result.drop!.downloads + 1 },
            })
          }
        />
      ) : (
        <h2>Opening transfer</h2>
      )}
    </section>
  );
}
