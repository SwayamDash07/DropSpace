"use client";
import { useState, useEffect } from "react";
import { Send, LogOut } from "lucide-react";
import Auth from "./Auth";
import Dashboard from "./Dashboard";
import { Recipient } from "./Transfer";

import { api } from "./apiClient";
export default function App() {
  const [user, set] = useState(null),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  async function run(fn) {
    wait(true);
    fail("");
    try {
      await fn();
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  async function home() {
    const u = await api("home");
    set(u);
    return u;
  }
  useEffect(() => {
    const hash = new URLSearchParams(location.hash.slice(1));
    if (hash.has("demo")) {
      history.replaceState(null, "", location.pathname);
      const access = hash.get("demo");
      if (hash.get("type") === "recovery") set({ access });
      else
        run(async () => {
          try {
            await api("confirm", { access });
            set({ note: "Email confirmed. Sign in to continue." });
          } catch {
            set({ note: "Link expired. Request another email." });
          }
        });
      return;
    }
    if (hash.has("access_token") || hash.has("error_description")) {
      history.replaceState(null, "", location.pathname);
      const recovery =
        hash.has("access_token") && hash.get("type") === "recovery";
      set(
        recovery
          ? {
              access: hash.get("access_token"),
              refresh: hash.get("refresh_token"),
            }
          : {
              note: hash.has("error_description")
                ? "Link expired. Request another email."
                : "Email confirmed. Sign in to continue.",
            },
      );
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
  const props = { run, home, user, fail };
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
