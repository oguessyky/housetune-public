import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

// Passwords and invites (D18). Neither can be read back from what is kept.

const COST = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, LONG = 32, AT_ONCE = 2;
const FIT = /^s1\.([\w-]{22})\.([\w-]{43})$/;

// each takes 32 MB and a tenth of a second on purpose, so only a few are done at once
let busy = 0;
const waiting: (() => void)[] = [];
async function worked(password: string, salt: Buffer): Promise<Buffer> {
  if (busy >= AT_ONCE) await new Promise<void>((go) => waiting.push(go)); else busy++;
  try { return await new Promise((done, fail) => scrypt(password.normalize("NFKC"), salt, LONG, COST, (e, key) => (e ? fail(e) : done(key)))); }
  finally { const next = waiting.shift(); if (next) next(); else busy--; }
}

export async function scramble(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `s1.${salt.toString("base64url")}.${(await worked(password, salt)).toString("base64url")}`;
}
/** Whether that was the password. With nothing kept it takes as long, so a name that is not there cannot be told by it. */
export async function unscrambles(password: string, kept: string | null): Promise<boolean> {
  const [, salt, key] = FIT.exec(kept ?? "") ?? [], made = await worked(password, Buffer.from(salt ?? "AAAAAAAAAAAAAAAAAAAAAA", "base64url"));
  return !!key && timingSafeEqual(made, Buffer.from(key, "base64url"));
}

export function nameProblem(name: unknown): string | null {
  if (typeof name !== "string" || !name.trim()) return "Choose a name.";
  return name.trim().length > 40 || /[\p{Cc}\p{Cf}]/u.test(name) ? "Use a name of at most 40 letters." : null;
}

/** What somebody signs in with (D146): one word, so it is typed the same everywhere. */
export function usernameProblem(name: unknown): string | null {
  if (typeof name !== "string" || !name.trim()) return "Choose a username.";
  if (/\s/.test(name.trim())) return "Leave out the spaces: a username is one word.";
  return /^[\p{L}\p{N}][\p{L}\p{M}\p{N}._-]{1,29}$/u.test(name.trim()) ? null : "Use 2 to 30 letters and numbers. A dot, a dash or _ may stand between them.";
}

/** What an invite link or a sign-in is known by: 192 bits, or 256. */
export const newCode = (bytes = 24) => randomBytes(bytes).toString("base64url");
export const hashOf = (code: string) => createHash("sha256").update(code).digest("base64url");
