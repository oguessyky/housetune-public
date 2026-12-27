import { isPage, late, tokenFits, type Limits, type Verdict } from "./guard.ts";
import { refusal } from "./local-only.ts";

// The door of the listening side (D83), which may be on the internet. It says what may pass; anything it does not name is not there.

export const COOKIE = "housetune-in";
/** The one a guest of a party has (D87), and how long. */
export const PARTY = "housetune-party", NIGHT = 12 * 3600;
export const STAYS = 90 * 86400;      // seconds someone stays signed in on a device that is not used
/** Kept for links that come from a chat, so it is Lax. Without https it only ever goes to this PC itself. */
export const cookieFor = (value: string, headers: Headers, name = COOKIE) =>
  `${name}=${value}; Path=/; Max-Age=${!value ? 0 : name === PARTY ? NIGHT : STAYS}; HttpOnly; SameSite=Lax${/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(headers.get("host") ?? "") ? "" : "; Secure"}`;
export function sessionIn(headers: Headers, name = COOKIE): string | null {
  const value = (headers.get("cookie") ?? "").split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);
  return value && /^[\w-]{43}$/.test(value) ? value : null;
}

/** Where someone comes from who is not signed in. Tailscale adds that as the last one; the ones before it anybody could write. */
export const homeOf = (headers: Headers) => headers.get("x-forwarded-for")?.split(",").at(-1)?.trim().slice(0, 60) || "here";

const ID = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}", SOME = "[^/]+";
const be = (...paths: string[]) => new RegExp(`^/api/(?:${paths.join("|")})$`);
/** Opened by the browser itself, which cannot add a token. */
const MEDIA = be(`songs/${ID}/(?:audio|video|cover|band|voice)`);
const READS = be("songs", `songs/${ID}`, `songs/${ID}/(?:lyrics|rhythm|scenes|parts|second)`, `songs/${ID}/lyrics/(?:check|fix)`, "fixes", "songs/(?:any|next)", "artists", `artists/${SOME}`, "playlists", `playlists/${ID}`, "share/[\\w-]{10}", "plays", "last", "me", "requests", "party");
const SENDS: Record<string, RegExp> = { PUT: be("last"), POST: be("plays", "share", "songs/some", "requests", `songs/${ID}/lyrics/fix`, "party"), PATCH: be("party", "me"), DELETE: be("plays", "me", `requests/${ID}`, `fixes/${ID}`, "party", `party/${ID}`) };
/** All that a guest of a party may do: look for songs, and ask for them. */
const GUESTS: Record<string, RegExp> = { GET: be("party/guest", "party/guest/songs"), POST: be("party/guest"), DELETE: be("party/guest", `party/guest/${ID}`) };
/** Whether a browser opens this as a page: a wrong address, and nothing that is for scripts or for Next.js itself, however it is written. */
function looksFor(path: string, headers: Headers): boolean {
  if (!headers.get("accept")?.includes("text/html")) return false;
  try { return !/^\/(?:api|_next)(?:\/|$)|\/\/|\/\.|\\/i.test(decodeURIComponent(path)); } catch { return false; }
}
/** Where someone is a guest, and not a person who signed in. */
export const forGuests = (path: string) => /^\/(api\/party\/guest|party)(\/|$)/.test(path);
/** What the browser runs beside the page (D120), and the icon (D122). They hold nothing of anyone, and are asked for without a page. */
const FILES = new Set(["/ahead.js", "/icon.svg", "/favicon.ico", "/apple-touch-icon.png"]);
const OPEN: Record<string, RegExp> = { GET: be("health"), POST: be("sign-in", "join", "party/join") };

export type Session = { id: string; person: string; guest?: boolean };
export type Came = { method: string; path: string; headers: Headers; secret: string; names: string[]; session: Session | null; now: number; limits: Limits };
const NOT_HERE: Verdict = { status: 404, error: "There is nothing here." };

export function door({ method, path, headers, secret, names, session: came, now, limits }: Came): Verdict {
  const guests = forGuests(path), session = came && !!came.guest === guests ? came : null;
  const why = refusal(method, headers, names);
  if (why) return { status: 403, error: why };
  const reads = method === "GET" || method === "HEAD", who = session?.person ?? `from ${homeOf(headers)}`, inside = session && { pass: session.person, session: session.id };
  /** Whoever opens a page begins their days anew in this browser too: `until` in the database moves on by itself (D123). */
  const stays = session && !guests && { cookie: cookieFor(sessionIn(headers)!, headers) };
  if (!path.startsWith("/api/")) return reads && (FILES.has(path) || isPage(path, "listen")) ? late(limits, "call", who, now) ?? { status: 200, ...inside, ...(!FILES.has(path) && stays) } : reads && looksFor(path, headers) ? late(limits, "call", who, now) ?? { ...NOT_HERE, lost: true } : NOT_HERE;
  if (OPEN[reads ? "GET" : method]?.test(path)) return { status: 200, ...inside };      // tries to sign in are counted where they are looked at

  if (!session) return { status: 401, error: "Sign in first." };
  if (reads && path === (guests ? "/api/party/guest/session" : "/api/session")) return late(limits, "call", who, now) ?? { status: 200, ...inside, ...stays };
  const media = reads && MEDIA.test(path);
  if (!media && !(guests ? GUESTS[reads ? "GET" : method] : reads ? READS : SENDS[method])?.test(path)) return NOT_HERE;
  if (!media && !tokenFits(secret, session.id, headers.get("authorization"), now)) return { status: 401, error: "This was not asked for by Housetune's own page. Open the page again." };
  return late(limits, media ? "media" : (path === "/api/requests" || path.endsWith("/lyrics/fix") || path === "/api/party/guest") && !reads ? "work" : "call", who, now) ?? { status: 200, ...inside };
}
