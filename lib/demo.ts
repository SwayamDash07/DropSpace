import type { Database } from "./types";
import fs from "node:fs";
import { hash, matches, check, token } from "./core";
export function read(): Database {
  fs.mkdirSync("data/files", { recursive: true });
  return fs.existsSync("data/demo.json")
    ? JSON.parse(fs.readFileSync("data/demo.json", "utf8"))
    : { users: [], drops: [] };
}
export function save(db: Database) {
  fs.writeFileSync("data/demo.json", JSON.stringify(db));
}
export async function demoAuth(
  action: string,
  { email, password, name, origin, access }: Record<string, string>,
  session?: string,
) {
  const db = read();
  let user = db.users.find((u) => u.email === email);
  const current = db.users.find(
    (u) => session && u.session === session && u.until! > Date.now(),
  );
  if (action === "current") return current;
  if (action === "logout") {
    if (current) current.session = null;
    save(db);
    return;
  }
  if (action === "register") {
    check(!user, "Account exists. Please sign in.");
    user = { id: token(), email, name, password: await hash(password) };
    db.users.push(user);
  }
  if (["register", "forgot", "resend"].includes(action)) {
    if (user && !!user.verified === (action === "forgot")) {
      user.ticket = token();
      user.expiry = Date.now() + 600000;
      const kind = action === "forgot" ? "recovery" : "signup";
      fs.writeFileSync(
        "data/mail.txt",
        origin + "/#demo=" + user.ticket + "&type=" + kind,
      );
      save(db);
    }
    return;
  }
  if (action === "login") {
    check(
      user && (await matches(password, user.password)),
      "Incorrect email or password.",
    );
    check(user.verified, "Verify your email first.");
    user.session = token();
    user.until = Date.now() + 3600000;
    save(db);
    return user.session;
  }
  user = db.users.find((u) => access && u.ticket === access);
  check(
    user &&
      user.expiry! > Date.now() &&
      !!user.verified === (action === "recover"),
    "Request a new link.",
  );
  if (action === "recover") {
    user.password = await hash(password);
  }
  user.session = token();
  user.until = Date.now() + 3600000;
  user.verified = true;
  delete user.ticket;
  user.expiry = 0;
  save(db);
  return user.session;
}
