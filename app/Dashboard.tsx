import type { Props, Drop } from "../lib/types";
import { useEffect, useState } from "react";
import {
  QrCode,
  Copy,
  Check,
  X,
  Trash2,
  Clock3,
  Link2,
  Inbox,
  Plus,
  Download,
  Folder,
  LockKeyhole,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import History from "./History";
import { api } from "./apiClient";
import { Upload, Downloads, size, Icon } from "./Transfer";

function Share({ url }: { url: string }) {
  const [copied, set] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      set(true);
      setTimeout(() => set(false), 2000);
    } catch {
      window.prompt("Copy this link", url);
    }
  }
  return (
    <>
      <QRCodeSVG value={url} size={162} className="mx-auto my-6" />
      <div className="flex gap-2">
        <input readOnly value={url} onFocus={(e) => e.target.select()} />
        <button onClick={copy}>
          {copied ? <Check /> : <Copy />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </>
  );
}
export default function Dashboard({ user, run, home, fail }: Props) {
  const [modal, show] = useState(""),
    [drop, select] = useState<Partial<Drop>>({}),
    [tab, switchTo] = useState("All");
  const id = drop.id;
  useEffect(() => {
    const next = Math.min(...user.drops!.map((row) => Date.parse(row.expires)));
    if (!Number.isFinite(next)) return;
    const timer = setTimeout(
      () => home().catch(() => fail("Refresh to update transfers.")),
      Math.max(3000, next - Date.now() + 1000),
    );
    return () => clearTimeout(timer);
  }, [user.drops!]);
  useEffect(() => {
    if (modal !== "receive") return;
    const timer = setInterval(async () => {
      try {
        const data = await home();
        const incoming = data.drops?.find((d) => d.invite === id);
        if (incoming) {
          select(incoming);
          show("received");
        } else if (!data.drops?.some((d) => d.id === id)) {
          show("");
          fail("Request closed.");
        }
      } catch {
        fail("Unable to check for files.");
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [modal, id]);
  const rows = user.drops!.filter((d) => d.size);
  const visible = rows.filter(
    (d) => tab === "All" || (tab === "Received" ? d.invite : !d.invite),
  );
  function remove() {
    run(async () => {
      await api("revoke", { id });
      show("");
      await home();
    });
  }
  return (
    <main>
      <section className="hero">
        <div>
          <h1>Hi, {user.name!.split(" ")[0]}</h1>
          <p>Share a file or request one from another device.</p>
          <div className="flex gap-3 mt-6">
            <button onClick={() => show("new")}>
              <Plus />
              New drop
            </button>
            <button
              className="secondary"
              onClick={() =>
                run(async () => {
                  select(await api("receive"));
                  show("receive");
                })
              }
            >
              <QrCode />
              Receive files
            </button>
          </div>
        </div>
        <img src="/flight.svg" alt="" />
      </section>
      <div className="stats">
        {(
          [
            [
              Link2,
              "Active links",
              rows.filter((d) => !d.invite && (!d.cap || d.downloads < d.cap))
                .length,
            ],
            [Download, "Downloads", rows.reduce((n, d) => n + d.downloads, 0)],
            [
              Folder,
              "Storage used",
              size(rows.reduce((n, d) => n + d.size, 0)),
            ],
          ] as const
        ).map(([Glyph, label, value]) => (
          <div className="card" key={label}>
            <span className="tile">
              <Glyph />
            </span>
            <div>
              <small>{label}</small>
              <h2>{value}</h2>
            </div>
          </div>
        ))}
      </div>
      <section className="card history">
        <div className="bar">
          <h2>{tab === "History" ? "History" : "Transfers"}</h2>
          <div className="flex gap-1">
            {["All", "Sent", "Received", "History"].map((t) => (
              <button
                key={t}
                className={tab === t ? "active" : "plain"}
                onClick={() => {
                  if (t === "History")
                    run(async () => {
                      await home();
                      switchTo(t);
                    });
                  else switchTo(t);
                }}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
        {tab === "History" ? (
          <History key={user.email} run={run} fail={fail} drops={user.drops!} />
        ) : !visible.length ? (
          <div className="empty">
            <Inbox size={35} />
            <b>No transfers here yet</b>
            <p>New transfers appear here until they expire.</p>
          </div>
        ) : (
          visible.map((d) => (
            <div key={d.id} className="row transfer">
              <Icon name={d.name} />
              <div className="flex-1 min-w-0">
                <b className="flex items-center gap-2">
                  <span className="truncate">{d.name}</span>
                  {d.locked && <LockKeyhole size={14} />}
                </b>
                <small>
                  {d.invite ? "Received" : "Sent"} · {size(d.size)} ·{" "}
                  {d.downloads} downloads
                </small>
              </div>
              <small className="expiry">
                <Clock3 />
                {d.cap && d.downloads >= d.cap
                  ? "Limit reached"
                  : "Expires " +
                    new Date(d.expires).toLocaleString("en-GB", {
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
              </small>
              <button
                className="plain"
                aria-label={d.invite ? "Open files" : "Share link"}
                onClick={() => {
                  select(d);
                  show(d.invite ? "received" : "share");
                }}
              >
                {d.invite ? <Download /> : <Link2 />}
              </button>
              <button
                className="plain"
                aria-label="Revoke"
                onClick={() => {
                  select(d);
                  show("delete");
                }}
              >
                <Trash2 />
              </button>
            </div>
          ))
        )}
      </section>
      {modal && (
        <div className="overlay">
          <section role="dialog" className="card panel">
            <button
              aria-label="Close"
              className="plain close"
              onClick={() => {
                fail("");
                if (modal === "receive") remove();
                else show("");
              }}
            >
              <X />
            </button>
            {modal === "new" ? (
              <Upload
                run={run}
                done={async (d) => {
                  select(d);
                  show("share");
                  switchTo("All");
                  await home();
                }}
              />
            ) : modal === "received" ? (
              <Downloads run={run} drop={drop as Drop} home={home} />
            ) : modal === "delete" ? (
              <>
                <h2>Delete transfer?</h2>
                <p>
                  This deletes the files and disables the link. A record stays
                  in History.
                </p>
                <button className="mt-6" onClick={remove}>
                  Delete transfer
                </button>
              </>
            ) : (
              <>
                <h2>
                  {modal === "receive" ? "Receive files" : "Share your drop"}
                </h2>
                <p>
                  {modal === "receive"
                    ? "Scan on another device to send files here. Keep this window open. The request lasts one hour."
                    : drop.locked
                      ? "Send the password separately."
                      : "Anyone with the link can download these files."}
                </p>
                <Share
                  url={
                    location.origin +
                    (modal === "receive" ? "/?receive=" + id : "/?d=" + id)
                  }
                />
                {modal === "receive" && (
                  <button className="text mt-5" onClick={remove}>
                    Cancel request
                  </button>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
