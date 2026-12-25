import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { refusal } from "./local-only.ts";
import { pageOf } from "./pages.ts";
import type { SideName } from "./side.ts";

// Who may call Housetune, and how often. A page gives its browser a pass, in a cookie no script can
// read, and the calls the page makes carry a token made for that pass. A program uses the key of the person it is for.

const PASS = "housetune", ENTERED = "housetune-admin", DAY = 86400_000, MONTH = 30 * DAY, HOUR = 3600_000, SHORTEST_KEY = 24, LONGER_AFTER = 7 * DAY;
const sign = (secret: string, what: string) => createHmac("sha256", secret).update(what).digest("base64url");
const same = (a: string, b: string) => { const [x, y] = [Buffer.from(a), Buffer.from(b)]; return x.length === y.length && timingSafeEqual(x, y); };

export function passFor(secret: string, now: number, id = randomBytes(12).toString("base64url")): { id: string; value: string } {
  const until = now + MONTH;
  return { id, value: `${id}.${until}.${sign(secret, `pass ${id} ${until}`)}` };
}
function passIn(secret: string, cookies: string | null, now: number): { id: string; until: number } | null {
  const [id, until, given] = (cookies ?? "").split(/;\s*/).find((c) => c.startsWith(`${PASS}=`))?.slice(PASS.length + 1).split(".") ?? [];
  return given && Number(until) > now && same(given, sign(secret, `pass ${id} ${until}`)) ? { id, until: Number(until) } : null;
}

// ---- whoever knows the admin's password (D90). It holds for one browser, for a month without a visit, and for that password
/** `stamp`: what changes with the password (lib/admin-password.ts). */
const entered = (secret: string, pass: string, stamp: string, until: number) => sign(secret, `entered ${pass} ${until} ${stamp}`);
export const inFor = (secret: string, pass: string, stamp: string, now: number) => `${now + MONTH}.${entered(secret, pass, stamp, now + MONTH)}`;
function enteredUntil(secret: string, pass: string, stamp: string, cookies: string | null, now: number): number | null {
  const [until, given] = (cookies ?? "").split(/;\s*/).find((c) => c.startsWith(`${ENTERED}=`))?.slice(ENTERED.length + 1).split(".") ?? [];
  return given && Number(until) > now && same(given, entered(secret, pass, stamp, Number(until))) ? Number(until) : null;
}
const cookieOf = (name: string, value: string, headers: Headers) => `${name}=${value}; Path=/; Max-Age=${value ? MONTH / 1000 : 0}; HttpOnly; SameSite=Strict${headers.get("x-forwarded-proto") === "https" ? "; Secure" : ""}`;
export const enterCookie = (value: string, headers: Headers) => cookieOf(ENTERED, value, headers);
/** What a page's token is made for: this browser, signed in with this password. */
export const seatOf = (pass: string, stamp: string) => `${pass} ${stamp}`;

// ---- a person's own key for programs. Only when it was made is kept; the key itself is worked out from that
/** When someone's key was last made by hand, and its number then. It changes by itself every month after that. */
export type Turn = { turn: number; since: number };
export type Keys = Record<string, Turn>;
const OVERLAP = 7 * DAY;
const turnAt = ({ turn, since }: Turn, now: number) => { const months = Math.max(0, Math.floor((now - since) / MONTH)); return { turn: turn + months, from: since + months * MONTH }; };
/** A new key, by hand: every one before it stops at once. */
export const renewed = (before: Turn | undefined, now: number): Turn => ({ turn: Math.max(Math.floor(now / 1000), before ? turnAt(before, now).turn + 1 : 0), since: now });
export function keyFor(secret: string, who: string, state: Turn, now: number): { key: string; until: number } {
  const { turn, from } = turnAt(state, now);
  return { key: `ht.${who}.${turn}.${sign(secret, `key ${who} ${turn}`)}`, until: from + MONTH };
}
function whoseKey(secret: string, given: string | null, keys: Keys, now: number): string | null {
  const [is, who, number, signed] = given?.split(".") ?? [];
  if (is !== "ht" || !signed || !Object.hasOwn(keys, who) || !same(signed, sign(secret, `key ${who} ${number}`))) return null;
  const { turn, from } = turnAt(keys[who], now), n = Number(number);
  return n === turn || (n === turn - 1 && n >= keys[who].turn && now < from + OVERLAP) ? who : null;
}

export function tokenFor(secret: string, pass: string, now: number): string {
  const until = now + HOUR;
  return `${until}.${sign(secret, `token ${pass} ${until}`)}`;
}
export function tokenFits(secret: string, pass: string, header: string | null, now: number): boolean {
  const [until, given] = /^Bearer (\d+)\.([\w-]+)$/.exec(header ?? "")?.slice(1) ?? [];
  return !!given && Number(until) > now && same(given, sign(secret, `token ${pass} ${until}`));
}

type Kind = "call" | "media" | "pass" | "import" | "work" | "upload" | "sign" | "join";
/** For each kind: how many at once, how many more each second, and how many times that for everyone together. */
const RATES: Record<Kind, [atOnce: number, perSecond: number, together: number]> = {
  call: [300, 6, 4], media: [900, 20, 3], pass: [80, 0.5, 1], import: [20, 1 / 20, 2], work: [20, 0.2, 2], upload: [600, 2, 1], sign: [8, 1 / 30, 12], join: [40, 1 / 10, 5],
};
const MOST_CALLERS = 10_000;

/** Counts what each caller asks for. A little is given back every second. */
export class Limits {
  #left = new Map<string, { n: number; at: number }>();
  get size() { return this.#left.size; }

  /** 0 when it may go on, or the seconds to wait. */
  take(kind: Kind, who: string, now: number): number {
    const [most, back, together] = RATES[kind];
    return this.#from(`${kind} ${who}`, most, back, now) || this.#from(`${kind} *`, most * together, back * together, now);
  }
  #from(name: string, most: number, back: number, now: number): number {
    const had = this.#left.get(name), n = had ? Math.min(most, had.n + ((now - had.at) / 1000) * back) : most;
    this.#left.delete(name);                                  // put at the end again, so the ones not seen for longest come first
    this.#left.set(name, { n: n >= 1 ? n - 1 : n, at: now });
    if (this.#left.size > MOST_CALLERS) for (const old of this.#left.keys()) { if (this.#left.size <= MOST_CALLERS * 0.9) break; if (!old.endsWith(" *")) this.#left.delete(old); }
    return n >= 1 ? 0 : Math.max(1, Math.ceil((1 - n) / back));
  }
}

// asked of the build itself, so that the listeners' one does not even name these
const FILE = process.env.HOUSETUNE_SIDE === "listen" ? null : "/api/links/export";
const WORK: Record<string, Kind> = process.env.HOUSETUNE_SIDE === "listen" ? {} : { "/api/upload": "upload", "/api/links/import": "import", "/api/scan": "work", "/api/listen": "work", "/api/links": "work" };
function kindOf(method: string, path: string): Kind {
  if (/^\/api\/songs\/[^/]+\/(audio|video|cover|band|voice)$/.test(path) || path === FILE) return "media";
  return method === "GET" || method === "HEAD" ? "call" : WORK[path] ?? "call";
}

export type Asked = { method: string; path: string; headers: Headers; secret: string; key: string | undefined; keys?: Keys; /** null when no password was chosen yet */ stamp: string | null; now: number; limits: Limits; /** What the admin side is called in the tailnet. */ names?: string[] };
/** `pass`: who it is. `session`: what their token is made for, where that is something else. `door`: on the admin side, whether they signed in, or are to choose a password. */
export type Verdict = { status: 200 | 401 | 403 | 404 | 429; error?: string; wait?: number; cookie?: string; also?: string; pass?: string; session?: string; door?: "in" | "out" | "new"; /** Nothing is there, and it is a person who looks: they are shown a page that says so. */ lost?: true };
export const isPage = (path: string, side: SideName) => !!pageOf(path, side);
export function late(limits: Limits, kind: Kind, who: string, now: number): Verdict | null {
  const wait = limits.take(kind, who, now);
  return wait ? { status: 429, wait, error: "Too much was asked for at once. Wait a moment." } : null;
}

export function guard({ method, path, headers, secret, key, keys = {}, stamp, now, limits, names }: Asked): Verdict {
  // Tailscale says so of whatever came from the internet. This side is never there (D9), whatever is set in Tailscale
  if (headers.has("tailscale-funnel-request")) return { status: 403, error: "This side is not on the internet." };
  const whose = whoseKey(secret, headers.get("x-api-key"), keys, now);
  const program = !!whose || (!!key && key.length >= SHORTEST_KEY && same(headers.get("x-api-key") ?? "", key));
  // a program has no page it comes from; one that names another site's is not a program
  const why = refusal(program && !headers.has("origin") ? "GET" : method, headers, names);
  if (why) return { status: 403, error: why };
  if (path === "/api/health") return { status: 200 };

  const kind = kindOf(method, path), wait = (kind: Kind, who: string) => late(limits, kind, who, now);
  if (whose) return wait(kind, whose) ?? { status: 200, pass: whose };
  if (program) return wait(kind, "key") ?? { status: 200 };

  const has = passIn(secret, headers.get("cookie"), now), pass = has?.id;
  const until = pass && stamp !== null ? enteredUntil(secret, pass, stamp, headers.get("cookie"), now) : null, door = stamp === null ? "new" : until ? "in" : "out", session = until ? seatOf(pass!, stamp!) : undefined;
  const longer = (until: number) => until - now < MONTH - LONGER_AFTER;
  if (!path.startsWith("/api/")) {
    if (pass) return wait("call", pass) ?? { status: 200, pass, door, session, ...(longer(has.until) && { cookie: cookieOf(PASS, passFor(secret, now, pass).value, headers) }), ...(until && longer(until) && { also: enterCookie(inFor(secret, pass, stamp!, now), headers) }) };
    const made = passFor(secret, now);
    return wait("pass", "new") ?? { status: 200, pass: made.id, door, cookie: cookieOf(PASS, made.value, headers) };
  }
  if (path === "/api/enter" && method === "POST") return wait("call", pass ?? "nobody") ?? { status: 200, pass };      // tries are counted where they are looked at
  if (!until) return { status: 401, error: "Sign in first." };
  if (path === "/api/session") return wait("call", pass!) ?? { status: 200, pass, session };
  if (!pass || (kind !== "media" && !tokenFits(secret, session!, headers.get("authorization"), now)))
    return { status: 401, error: "This was not asked for by Housetune's own page. Open the page again." };
  return wait(kind, pass) ?? { status: 200, pass, session };
}
