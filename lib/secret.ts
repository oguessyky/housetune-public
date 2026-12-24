import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { stampNow } from "./admin-password.ts";
import { adminNames, listenNames } from "./addresses.ts";
import { guestOf } from "./parties.ts";
import { sessionOf } from "./people.ts";
import { door, forGuests, homeOf } from "./door.ts";
import { KEYS, LISTENING, SECRET } from "./folders.ts";
import { ADMIN } from "./side.ts";
import { Limits, guard, keyFor, renewed, type Keys, type Verdict } from "./guard.ts";

const holder = globalThis as typeof globalThis & { housetuneSecret?: string; housetuneLimits?: Limits; housetuneKeys?: Keys };

/** What passes are signed with: made once, and kept with this Housetune's own data. */
export function secret(): string {
  if (holder.housetuneSecret) return holder.housetuneSecret;
  if (!ADMIN) return (holder.housetuneSecret = readFileSync(path.join(/*turbopackIgnore: true*/ LISTENING, "secret.key"), "utf8").trim());      // made by the admin side, for this one alone
  try {
    mkdirSync(path.dirname(SECRET), { recursive: true });
    writeFileSync(SECRET, randomBytes(32).toString("base64url"), { flag: "wx", mode: 0o600 });
  } catch (e) { if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e; }
  const kept = readFileSync(SECRET, "utf8").trim();
  if (kept.length < 32) throw new Error("secret.key is damaged: delete it, and a new one is made");
  return (holder.housetuneSecret = kept);
}

// ---- each person's own key for programs
function keys(): Keys {
  if (holder.housetuneKeys) return holder.housetuneKeys;
  let kept: Keys = {};
  try {
    for (const [who, t] of Object.entries(JSON.parse(readFileSync(KEYS, "utf8")) as Keys)) if (Number.isInteger(t?.turn) && Number.isFinite(t.since)) kept[who] = { turn: t.turn, since: t.since };
  } catch (e) { if ((e as NodeJS.ErrnoException).code !== "ENOENT") { console.error("keys.json could not be read, so nobody has a key now:", (e as Error).message); kept = {}; } }
  return (holder.housetuneKeys = kept);
}
function keep(to: Keys) {
  mkdirSync(path.dirname(KEYS), { recursive: true });
  writeFileSync(`${KEYS}.part`, JSON.stringify(to), { mode: 0o600 });
  renameSync(`${KEYS}.part`, KEYS);
  holder.housetuneKeys = to;
}
export function ownKey(who: string): { key: string; until: number } | null {
  const mine = Object.hasOwn(keys(), who) ? keys()[who] : null;
  return mine && keyFor(secret(), who, mine, Date.now());
}
export function newKey(who: string) { keep({ ...keys(), [who]: renewed(keys()[who], Date.now()) }); return ownKey(who)!; }
export function dropKey(who: string) { const { [who]: _, ...rest } = keys(); keep(rest); }

const limits = () => (holder.housetuneLimits ??= new Limits());
export const check = (request: Request): Verdict => guard({ method: request.method, path: new URL(request.url).pathname, headers: request.headers,
  secret: secret(), key: process.env.HOUSETUNE_API_KEY, keys: request.headers.has("x-api-key") ? keys() : {}, stamp: stampNow(), now: Date.now(), limits: limits(), names: adminNames() });

/** Where the listening side is opened: on the internet, or on this PC alone. */
export const listenAddress = () => { const [name] = listenNames(); return { online: !!name, address: name ? `https://${name}` : `http://localhost:${process.env.HOUSETUNE_LISTEN_PORT || 3001}` }; };
export const checkPerson = async (request: Request): Promise<Verdict> => door({ method: request.method, path: new URL(request.url).pathname, headers: request.headers,
  secret: secret(), names: listenNames(), session: await (forGuests(new URL(request.url).pathname) ? guestOf : sessionOf)(request.headers), now: Date.now(), limits: limits() });
/** Seconds to wait before a password is looked at: for this name, and for where it comes from. */
export const tooOften = (name: string, headers: Headers) => limits().take("sign", `name ${name.trim().toLowerCase().slice(0, 60)}`, Date.now())
  || limits().take("sign", `from ${homeOf(headers)}`, Date.now());

/** Seconds to wait before a party's code is looked at. A whole room may come from one address. */
export const tooManyCodes = (headers: Headers) => limits().take("join", `from ${homeOf(headers)}`, Date.now());

export const refuse = ({ status, error, wait }: Verdict) => Response.json({ error }, { status, headers: { "cache-control": "no-store", ...(wait && { "retry-after": String(wait) }) } });
