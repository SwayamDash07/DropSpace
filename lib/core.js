import { createClient } from "@supabase/supabase-js";
import { randomBytes, scrypt } from "node:crypto";
import { promisify } from "node:util";
export const local = process.env.DROPSPACE_DEMO === "true";
export const token = () => randomBytes(24).toString("hex");
export async function hash(value, salt = token()) {
  return (
    salt + ":" + (await promisify(scrypt)(value, salt, 64)).toString("hex")
  );
}
export async function matches(value, stored) {
  return !!stored && stored === (await hash(value, stored.split(":")[0]));
}
export function check(ok, message) {
  if (!ok) throw new InputError(message);
}
export class InputError extends Error {}
export function client(admin = false) {
  return createClient(
    process.env.SUPABASE_URL,
    admin
      ? process.env.SUPABASE_SECRET_KEY
      : process.env.SUPABASE_PUBLISHABLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
export function unwrap({ data, error }) {
  if (error) throw error;
  return data;
}
