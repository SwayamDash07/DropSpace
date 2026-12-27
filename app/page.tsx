"use client";
import type { Screen, Props } from "../lib/types";
import { useState, useEffect, useRef } from "react";
import { Send, LogOut } from "lucide-react";
import Auth from "./Auth";
import Dashboard from "./Dashboard";
import { Recipient } from "./Transfer";

import { api } from "./apiClient";
export default function App() {
  const [user, set] = useState<Screen | null>(null),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  async function run(fn: Parameters<Props["run"]>[0]) {
    wait(true);
    fail("");
    try {
      await fn();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  async function home() {
    const u = await api("home");
    set(u);
    return u;
  }
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const hash = new URLSearchParams(location.hash.slice(1));
    const access = hash.get("demo") || hash.get("access_token");
    if (access || hash.has("error_description")) {
      history.replaceState(null, "", location.pathname);
      const type = hash.get("type");
      const invalid = { note: "Link expired. Request another email." };
      if (!access || hash.has("error_description")) set(invalid);
      else if (type === "recovery")
        set({ access, refresh: hash.get("refresh_token") });
      else if (type === "signup" || type === "email") {
        run(async () => {
          try {
            await api("confirm", { access });
          } catch {
            set(invalid);
            return;
          }
          if (typeof BroadcastChannel !== "undefined") {
            const channel = new BroadcastChannel("dropspace-auth");
            channel.postMessage("confirmed");
            channel.close();
          }
          await home();
        });
      } else set(invalid);
      return;
    }
    const q = new URLSearchParams(location.search);
    if (q.has("d") || q.has("receive"))
      set({ link: q.get("d") || q.get("receive"), receive: q.has("receive") });
    else
      run(async () => {
        const data = await api("home");
        set((previous) =>
          previous?.access || previous?.note ? previous : data,
        );
      });
  }, []);
  const props = { run, home, user: user!, fail };
  return (
    <>
      <header>
        <nav>
          <a href="/" className="brand">
            <span>
              <Send size={22} />
            </span>
            DropSpace
          </a>
          {user?.name && (
            <div className="flex items-center gap-3">
              <span className="avatar">{user.name[0].toUpperCase()}</span>
              <b className="hidden sm:block">{user.name}</b>
              <button
                className="plain"
                aria-label="Sign out"
                title="Sign out"
                onClick={() =>
                  run(async () => {
                    await api("logout");
                    set({ page: "login", note: "Signed out successfully." });
                  })
                }
              >
                <LogOut />
              </button>
            </div>
          )}
        </nav>
      </header>
      <fieldset disabled={busy}>
        {!user ? null : user.link ? (
          <Recipient {...props} />
        ) : user.name ? (
          <Dashboard {...props} />
        ) : (
          <Auth {...props} />
        )}
      </fieldset>
      {error && (
        <button role="alert" className="error" onClick={() => fail("")}>
          {error}
        </button>
      )}
      {busy && <div className="progress" />}
    </>
  );
}
