import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { api } from "./apiClient";
const titles = {
  login: "Welcome back",
  register: "Create your account",
  verify: "Check your inbox",
  forgot: "Forgot password?",
  reset: "Reset password",
  recover: "Reset password",
};
const buttons = {
  login: "Sign in",
  register: "Create account",
  verify: "Verify email",
  forgot: "Send reset code",
  reset: "Update password",
  recover: "Update password",
};
export default function Auth({ user, run, home, fail }) {
  const [page, go] = useState(user.access ? "recover" : "login"),
    [email, set] = useState(""),
    [note, say] = useState(user.note);
  function move(p, msg = "") {
    go(p);
    say(msg);
    fail("");
  }
  function submit(e) {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    run(async () => {
      const result = await api(
        page,
        page === "recover"
          ? { ...values, access: user.access, refresh: user.refresh }
          : { ...values, email },
      );
      if (result.page === "home") return home();
      move(
        result.page,
        page === "verify"
          ? "Email verified. Sign in to continue."
          : page === "reset" || page === "recover"
            ? "Password updated. Sign in to continue."
            : "",
      );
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
      <form key={page} onSubmit={submit}>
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
                  : page === "verify" || user.local
                    ? "Enter the code sent to " + email + "."
                    : "Open the link sent to " +
                      email +
                      " or enter a code if your email includes one."}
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
        {page === "recover" ? null : ["verify", "reset"].includes(page) ? (
          <label>
            Verification code
            <input
              required
              name="code"
              autoComplete="one-time-code"
              inputMode="numeric"
              pattern="[0-9]{6,10}"
              placeholder="Enter code"
            />
          </label>
        ) : (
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
        {["register", "login", "reset", "recover"].includes(page) && (
          <label>
            {page === "reset" || page === "recover"
              ? "New password"
              : "Password"}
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
        <button className="w-full mt-6">
          {buttons[page]}
          <ArrowRight />
        </button>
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
                move("verify", "New code requested.");
              })
            }
          >
            Resend verification code
          </button>
        )}
      </form>
    </main>
  );
}
