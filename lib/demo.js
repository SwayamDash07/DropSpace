import fs from "node:fs";
import { randomInt } from "node:crypto";
import { hash, matches, check, token } from "./core";
export function read() {
  fs.mkdirSync("data/files", { recursive: true });
  return fs.existsSync("data/demo.json")
    ? JSON.parse(fs.readFileSync("data/demo.json", "utf8"))
    : { users: [], drops: [] };
}
export function save(db) {
  fs.writeFileSync("data/demo.json", JSON.stringify(db));
}
export async function demoAuth(
  action,
  { email, password, name, code },
  session,
) {
  const db = read();
  let user = db.users.find((u) => u.email === email);
  const current = db.users.find(
    (u) => session && u.session === session && u.until > Date.now(),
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
      user.code = String(randomInt(100000, 1000000));
      user.expiry = Date.now() + 600000;
      user.attempts = 5;
      fs.writeFileSync("data/mail.txt", email + " " + user.code);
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
  check(
    user &&
      user.expiry > Date.now() &&
      user.attempts > 0 &&
      !!user.verified === (action === "reset"),
    "Request a new code.",
  );
  user.attempts--;
  save(db);
  check(code === user.code, "Incorrect code.");
  if (action === "reset") {
    user.password = await hash(password);
    user.session = null;
  }
  user.verified = true;
  delete user.code;
  user.expiry = 0;
  save(db);
}
