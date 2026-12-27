import type { Identity } from "./types";
import { cookies } from "next/headers";
import { local, client, check } from "./core";
import { demoAuth } from "./demo";
async function cloud(
  action: string,
  { email, password, name, access }: Record<string, string>,
  session?: string,
) {
  const auth = client().auth;
  if (action === "confirm") {
    const { data, error } = await auth.getUser(access);
    check(
      !error && data.user?.email_confirmed_at,
      "Invalid confirmation link.",
    );
    return access;
  }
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
  let result!: { error: Error | null; data: object | null };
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
  check(!result.error, result.error?.message);
  return (result.data as { session?: { access_token: string } } | null)?.session
    ?.access_token;
}
export function account(): Promise<Identity | undefined>;
export function account(
  action: string,
  fields: Record<string, string>,
): Promise<{ page: string }>;
export async function account(
  action = "current",
  fields: Record<string, string> = {},
) {
  const jar = await cookies();
  const session = jar.get("drop")?.value;
  const auth = local ? demoAuth : cloud;
  function signedIn(value: string) {
    jar.set("drop", value, {
      httpOnly: true,
      secure: !local && process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 3600,
      path: "/",
    });
    return { page: "home" };
  }
  if (action === "recover") {
    check(
      fields.access && (local || fields.refresh),
      "Request a new recovery link.",
    );
    check(
      fields.password?.length >= 8 && fields.password.length <= 128,
      "Use 8 to 128 characters.",
    );
    if (local) {
      return signedIn((await demoAuth(action, fields)) as string);
    }
    const service = client().auth;
    const { error } = await service.setSession({
      access_token: fields.access,
      refresh_token: fields.refresh,
    });
    check(!error, "Request a new recovery link.");
    const update = await service.updateUser({ password: fields.password });
    check(!update.error, update.error?.message);
    await service.signOut({ scope: "others" });
    const { data } = await service.getSession();
    check(
      data.session?.access_token,
      "Password updated. Please sign in again.",
    );
    return signedIn(data.session.access_token);
  }
  if (action === "current") return auth(action, {}, session);
  if (action === "confirm") {
    check(
      typeof fields.access === "string" && fields.access.length > 0,
      "Invalid confirmation link.",
    );
  } else if (action !== "logout") {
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
    if (["register", "login"].includes(action))
      check(
        fields.password.length >= 8 && fields.password.length <= 128,
        "Use 8 to 128 characters.",
      );
  }
  const value = await auth(action, fields, session);
  if (action === "login" || action === "confirm")
    return signedIn(value as string);
  if (action === "logout") jar.delete("drop");
  return {
    page:
      (
        {
          register: "verify",
          forgot: "reset",
          resend: "verify",
          login: "home",
        } as Record<string, string>
      )[action] || "login",
  };
}
