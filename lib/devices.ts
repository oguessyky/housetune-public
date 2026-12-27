// What somebody played last is there on all their devices (D163).

/** The songs around the one that plays, as a browser remembers them. */
export type KeptQueue = { past: string[]; added: string[]; rest: string[]; liked?: number; byHand: boolean; next: string | null; playlist: string | null; name?: string };
/** `queue` null: it did not change since it was last told. */
export type Last = { song: string; at: number; device: string; queue: KeptQueue | null };
type Place = { song: string; at: number };
const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/, MOST = 400, isText = (v: unknown, most: number): v is string => typeof v === "string" && v.length <= most;

function queueIn(v: unknown): KeptQueue | null {
  if (!v || typeof v !== "object") return null;
  const { past, added, rest, liked, byHand, next, playlist, name } = v as Record<string, unknown>;
  if (![past, added, rest].every((l) => Array.isArray(l) && l.length <= MOST && l.every((id) => typeof id === "string" && ID.test(id)))) return null;
  if (typeof byHand !== "boolean" || !(next === null || (isText(next, 500) && next.startsWith("/api/songs"))) || !(playlist === null || isText(playlist, 300))) return null;
  return { past, added, rest, byHand, next, playlist, ...(Number.isInteger(liked) && { liked }), ...(isText(name, 300) && { name }) } as KeptQueue;
}
/** What a page tells of the song it plays; null when it is not that. */
export function lastIn(body: unknown): Last | null {
  const { song, at, device, queue = null } = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  if (typeof song !== "string" || !ID.test(song) || typeof at !== "number" || !(at >= 0 && at < 86_400) || typeof device !== "string" || !/^[\w-]{16,40}$/.test(device)) return null;
  const list = queue === null ? null : queueIn(queue);
  return queue !== null && !list ? null : { song, at: Math.round(at * 10) / 10, device, queue: list };
}
/** Which song a page opens with: the one of a link; else what another device played after this one did; else its own. */
export const whichPlace = ({ link, own, theirs, device }: { link: Place | null; own: Place | null; theirs: Last | null; device: string }): "link" | "theirs" | "own" =>
  link ? "link" : theirs && (theirs.device !== device || !own) ? "theirs" : "own";
