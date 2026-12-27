import type { Props } from "../lib/types";
import { useState, useEffect } from "react";
import { ArrowRight, CircleCheck } from "lucide-react";
import { api } from "./apiClient";
const titles = {
  login: "Welcome back",
  register: "Create your account",
  verify: "Check your inbox",
  forgot: "Forgot password?",
  reset: "Check your inbox",
  recover: "Reset password",
};
type Page = keyof typeof titles | "confirmed";
const buttons: Partial<Record<Page, string>> = {
  login: "Sign in",
  register: "Create account",
  forgot: "Send reset link",
  recover: "Update password",
};
export default function Auth({ user, run, home, fail }: Props) {
  const [page, go] = useState<Page>(user.access ? "recover" : "login"),
    [email, set] = useState(""),
    [note, say] = useState(user.note);
  useEffect(() => {
    if (page !== "verify" && page !== "reset") return;
    const started = Date.now();
    let active = true;
    const channel =
      typeof BroadcastChannel !== "undefined"
        ? new BroadcastChannel("dropspace-auth")
        : null;
    async function checkSession() {
      if (
        page === "reset" &&
        Number(localStorage.getItem("dropspace-reset") || 0) < started
      )
        return;
      const session = await api("session").catch(() => null);
      if (
        active &&
        session?.email?.toLowerCase() === email.trim().toLowerCase()
      ) {
        move("confirmed");
      }
    }
    if (channel) channel.onmessage = checkSession;
    window.addEventListener("storage", checkSession);
    window.addEventListener("focus", checkSession);
    checkSession();
    return () => {
      active = false;
      channel?.close();
      window.removeEventListener("storage", checkSession);
      window.removeEventListener("focus", checkSession);
    };
  }, [page, email]);
  function move(p: Page, msg = "") {
    go(p);
    say(msg);
    fail("");
  }
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    run(async () => {
      const result = await api(
        page as "login" | "register" | "forgot" | "recover",
        page === "recover"
          ? { ...values, access: user.access, refresh: user.refresh }
          : { ...values, email },
      );
      if (result.page === "home") {
        if (page === "recover") {
          localStorage.setItem("dropspace-reset", String(Date.now()));
        }
        return home();
      }
      move(result.page);
    });
  }
  return (
    <main className="auth card">
      <aside>
        <h1>
          Share files.
          <br />
          Leave no clutter.
        </h1>
        <p>One link for your files. You decide when it disappears.</p>
        <img alt="" src="/flight.svg" />
      </aside>
      {page === "confirmed" ? (
        <div className="self-center p-8 sm:p-14" role="status">
          <CircleCheck className="mb-5 text-emerald-600" size={42} />
          <h2>Successfully signed in.</h2>
          <p>You may close this page.</p>
        </div>
      ) : (
        <form key={page} onSubmit={submit} onInput={() => say("")}>
          <h2>{titles[page]}</h2>
          <p>
            {page === "login"
              ? "Sign in to manage your transfers."
              : page === "register"
                ? "Start sharing temporary links."
                : page === "forgot"
                  ? "Enter your email to request a password reset."
                  : page === "recover"
                    ? "Choose a new password."
                    : page === "verify"
                      ? "Open the confirmation link sent to " +
                        email +
                        " to finish signing up."
                      : "If an account exists for " +
                        email +
                        ", we’ll send a password reset link."}
          </p>
          {page === "register" && (
            <label>
              Full name
              <input
                name="name"
                required
                minLength={2}
                maxLength={50}
                placeholder="Alex Morgan"
              />
            </label>
          )}
          {["login", "register", "forgot"].includes(page) && (
            <label>
              Email address
              <input
                type="email"
                required
                value={email}
                onChange={(e) => set(e.target.value)}
                placeholder="alex@example.com"
              />
            </label>
          )}
          {["register", "login", "recover"].includes(page) && (
            <label>
              {page === "recover" ? "New password" : "Password"}
              <input
                required
                type="password"
                name="password"
                minLength={8}
                maxLength={128}
                placeholder="At least 8 characters"
              />
            </label>
          )}
          {page === "login" && (
            <button
              className="text right"
              type="button"
              onClick={() => move("forgot")}
            >
              Forgot password?
            </button>
          )}
          {note && <p role="status">{note}</p>}
          {buttons[page] && (
            <button className="w-full mt-6">
              {buttons[page]}
              <ArrowRight />
            </button>
          )}
          <div className="center">
            {page === "login" ? (
              <>
                New to DropSpace?{" "}
                <button
                  type="button"
                  className="text"
                  onClick={() => move("register")}
                >
                  Create account
                </button>
              </>
            ) : (
              <button
                type="button"
                className="text"
                onClick={() => move("login")}
              >
                Back to sign in
              </button>
            )}
          </div>
          {page === "verify" && email && (
            <button
              className="text mt-4"
              type="button"
              onClick={() =>
                run(async () => {
                  await api("resend", { email });
                  move("verify", "New confirmation link requested.");
                })
              }
            >
              Resend confirmation link
            </button>
          )}
        </form>
      )}
    </main>
  );
}
