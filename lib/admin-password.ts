import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { mkdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { ADMIN_PASSWORD } from "./folders.ts";
import { scramble, unscrambles } from "./password.ts";

// The password of the admin side (D90). It is in a file beside the songs and not in the database, so losing the database does
// not open that side to whoever comes first. Who can delete the file already has everything: that is the way back when it is forgotten.

function kept(): string | null {
  try { return readFileSync(ADMIN_PASSWORD, "utf8"); } catch (e) { if ((e as NodeJS.ErrnoException).code === "ENOENT") return null; throw e; }
}
/** What signing in is tied to: another password has another one, so every browser is signed out by it. Null when none was chosen yet. */
export function stampNow(): string | null { const text = kept(); return text === null ? null : createHash("sha256").update(text).digest("base64url"); }

const written = async (password: string) => JSON.stringify({ password: await scramble(password) });
/** The first one. False when somebody chose one already. */
export async function choosePassword(password: string): Promise<boolean> {
  if (kept() !== null) return false;
  const text = await written(password);
  await mkdir(path.dirname(ADMIN_PASSWORD), { recursive: true });
  return writeFile(ADMIN_PASSWORD, text, { flag: "wx", mode: 0o600 }).then(() => true, (e: NodeJS.ErrnoException) => { if (e.code === "EEXIST") return false; throw e; });
}
export async function isPassword(password: string): Promise<boolean> {
  let is: unknown = null;
  try { is = (JSON.parse(kept() ?? "{}") as { password?: unknown }).password; } catch { console.error("admin-password.json is damaged: delete it, and a new password can be chosen"); }
  return unscrambles(password, typeof is === "string" ? is : null);
}
export async function changePassword(old: string, password: string): Promise<boolean> {
  if (!(await isPassword(old))) return false;
  await writeFile(`${ADMIN_PASSWORD}.part`, await written(password), { mode: 0o600 });
  await rename(`${ADMIN_PASSWORD}.part`, ADMIN_PASSWORD);
  return true;
}
