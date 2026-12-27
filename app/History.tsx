import type { Props, Drop, Archive } from "../lib/types";
import { useEffect, useState } from "react";
import { History as HistoryIcon, Trash2, X } from "lucide-react";
import { api } from "./apiClient";
import { Icon, size } from "./Transfer";

export default function History({
  run,
  fail,
  drops,
}: Pick<Props, "run" | "fail"> & { drops: Drop[] }) {
  const [offset, page] = useState(0),
    [data, load] = useState<Archive | null>(null),
    [selected, choose] = useState<string[]>([]),
    [pending, confirm] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    api("history", { offset })
      .then((result) => {
        if (!live) return;
        if (!result.items.length && offset) {
          page(0);
          return;
        }
        load(result);
        choose([]);
      })
      .catch((e) => {
        if (live) fail(e.message);
      });
    return () => {
      live = false;
    };
  }, [offset, drops]);
  function erase() {
    run(async () => {
      await api("forget", { id: pending.join(",") });
      confirm([]);
      choose([]);
      const result = await api("history", { offset });
      if (!result.items.length && offset) page(offset - 50);
      else load(result);
    });
  }
  if (!data) return <p className="p-6">Loading history...</p>;
  if (!data.items.length)
    return (
      <div className="empty">
        <HistoryIcon size={35} />
        <b>No history yet</b>
        <p>Deleted and expired transfers appear here.</p>
      </div>
    );
  const all = selected.length === data.items.length;
  return (
    <>
      <div className="history-actions">
        <label>
          <input
            type="checkbox"
            checked={all}
            onChange={() => choose(all ? [] : data.items.map((d) => d.id))}
          />
          {selected.length
            ? selected.length + " selected"
            : data.more || offset
              ? "Select page"
              : "Select all"}
        </label>
        {selected.length ? (
          <button className="danger" onClick={() => confirm(selected)}>
            <Trash2 />
            Delete selected
          </button>
        ) : (
          <small>Files are no longer available</small>
        )}
      </div>
      {data.items.map((d) => (
        <div
          key={d.id}
          className={
            "row transfer past " + (selected.includes(d.id) ? "chosen" : "")
          }
        >
          <input
            type="checkbox"
            aria-label={"Select " + d.name}
            checked={selected.includes(d.id)}
            onChange={(e) =>
              choose(
                e.target.checked
                  ? [...selected, d.id]
                  : selected.filter((i) => i !== d.id),
              )
            }
          />
          <Icon name={d.name} />
          <div className="flex-1 min-w-0">
            <b className="block truncate">{d.name}</b>
            <small>
              {d.received ? "Received" : "Sent"} · {size(d.size)} ·{" "}
              {d.downloads} {d.downloads === 1 ? "download" : "downloads"}
            </small>
          </div>
          <span className={"reason " + d.reason}>{d.reason}</span>
          <small className="ended">
            {new Date(d.ended).toLocaleString("en-GB", {
              day: "numeric",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </small>
          <button
            className="plain"
            title="Delete permanently"
            aria-label={"Delete permanently " + d.name}
            onClick={() => confirm([d.id])}
          >
            <Trash2 />
          </button>
        </div>
      ))}
      {(offset > 0 || data.more) && (
        <div className="bar">
          <button
            className="plain"
            disabled={!offset}
            onClick={() => page(offset - 50)}
          >
            Previous
          </button>
          <small>Page {offset / 50 + 1}</small>
          <button
            className="plain"
            disabled={!data.more}
            onClick={() => page(offset + 50)}
          >
            Next
          </button>
        </div>
      )}
      {pending.length > 0 && (
        <div className="overlay">
          <section
            className="panel card"
            role="dialog"
            aria-modal="true"
            aria-label="Delete history"
          >
            <button
              className="plain close"
              aria-label="Close"
              onClick={() => confirm([])}
            >
              <X />
            </button>
            <h2>Delete permanently?</h2>
            <p>
              {pending.length === 1
                ? "This will remove one record"
                : "This will remove " + pending.length + " records"}{" "}
              from your history. You cannot undo this.
            </p>
            <div className="flex gap-2 justify-end mt-6">
              <button className="plain" onClick={() => confirm([])}>
                Cancel
              </button>
              <button className="danger" onClick={erase}>
                Delete permanently
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
