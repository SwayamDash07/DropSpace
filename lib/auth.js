import { cookies } from "next/headers";
import { local, client, check } from "./core";
import { demoAuth } from "./demo";
async function cloud(action, { email, password, name, code }, session) {
  const auth = client().auth;
  if (action === "current") {
    if (!session) return;
    const {
      data: { user },
    } = await auth.getUser(session);
    if (user)
      return { id: user.id, email: user.email, name: user.user_metadata.name };
    return;
  }
  if (action === "logout") {
    if (session) await client(true).auth.admin.signOut(session, "local");
    return;
  }
  let result;
  if (action === "register")
    result = await auth.signUp({
      email,
      password,
      options: { data: { name } },
    });
  if (action === "resend")
    result = await auth.resend({ type: "signup", email });
  if (action === "login")
    result = await auth.signInWithPassword({ email, password });
  if (action === "forgot") result = await auth.resetPasswordForEmail(email);
  if (action === "verify" || action === "reset") {
    result = await auth.verifyOtp({
      email,
      token: code,
      type: action === "reset" ? "recovery" : "email",
    });
    if (!result.error && action === "reset")
      result = await auth.updateUser({ password });
    if (!result.error)
      await auth.signOut({ scope: action === "reset" ? "global" : "local" });
  }
  check(!result.error, result.error?.message);
  return result.data?.session?.access_token;
}
export async function account(action = "current", fields = {}) {
  const jar = await cookies();
  const session = jar.get("drop")?.value;
  const auth = local ? demoAuth : cloud;
  if (action === "recover") {
    check(
      !local && fields.access && fields.refresh,
      "Request a new recovery link.",
    );
    check(
      fields.password?.length >= 8 && fields.password.length <= 128,
      "Use 8 to 128 characters.",
    );
    const service = client().auth;
    const { error } = await service.setSession({
      access_token: fields.access,
      refresh_token: fields.refresh,
    });
    check(!error, "Request a new recovery link.");
    const update = await service.updateUser({ password: fields.password });
    check(!update.error, update.error?.message);
    await service.signOut();
    jar.delete("drop");
    return { page: "login" };
  }
  if (action === "current") return auth(action, {}, session);
  if (action !== "logout") {
    fields.email = fields.email.trim().toLowerCase();
    check(
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email) &&
        fields.email.length <= 254,
      "Check your email address.",
    );
    if (action === "register")
      check(
        fields.name.trim().length >= 2 && fields.name.length <= 50,
        "Enter your name.",
      );
    if (["register", "reset", "login"].includes(action))
      check(
        fields.password.length >= 8 && fields.password.length <= 128,
        "Use 8 to 128 characters.",
      );
    if (["reset", "verify"].includes(action))
      check(/^\d{6,10}$/.test(fields.code), "Enter the code from your email.");
  }
  const value = await auth(action, fields, session);
  if (action === "login")
    jar.set("drop", value, {
      httpOnly: true,
      secure: !local && process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 3600,
      path: "/",
    });
  if (action === "logout") jar.delete("drop");
  return {
    page:
      { register: "verify", forgot: "reset", resend: "verify", login: "home" }[
        action
      ] || "login",
  };
}
