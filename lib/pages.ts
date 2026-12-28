import { codeIn } from "./party-code.ts";
import { SIDE, type SideName } from "./side.ts";

const PLAIN = ["music", "playlists", "artists", "import", "people", "reports", "ask", "settings"] as const;
/** Pages that only one side has. */
const ONLY: Partial<Record<(typeof PLAIN)[number], SideName>> = { import: "admin", people: "admin", reports: "admin", ask: "listen" };
export type Page = { name: "now" | (typeof PLAIN)[number] } | { name: "playlist"; id: string } | { name: "lyrics"; id: string } | { name: "report"; id: string } | { name: "requests" } | { name: "artist"; artist: string } | { name: "shared"; code: string } | { name: "join"; code: string } | { name: "party"; code: string | null };

const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
/** The page an address is for, or null when this side has none. */
export function pageOf(path: string, side: SideName = SIDE): Page | null {
  const [, first = "", id, more] = path.split("/");
  if (more !== undefined) return null;
  if (first === "s") return id && /^[\w-]{10}$/.test(id) ? { name: "shared", code: id } : null;
  if (first === "join") return side === "listen" && id && /^[\w-]{8,64}$/.test(id) ? { name: "join", code: id } : null;
  if (first === "party") return side === "listen" && (id === undefined || codeIn(id)) ? { name: "party", code: codeIn(id) } : null;
  if (id && first === "artists") {
    try { return { name: "artist", artist: decodeURIComponent(id) }; } catch { return null; }
  }
  if (id && first === "lyrics" && ID.test(id)) return { name: "lyrics", id };
  if (id && first === "reports") return side === "admin" && ID.test(id) ? { name: "report", id } : null;
  if (first === "people" && id === "requests") return side === "admin" ? { name: "requests" } : null;      // who asked for which song (D173)
  if (id) return first === "playlists" && ID.test(id) ? { name: "playlist", id } : null;
  if (!first) return { name: "now" };
  const name = PLAIN.find((p) => p === first);
  return name && (ONLY[name] ?? side) === side ? { name } : null;
}
/** Whether an address is Now playing, which has the short link of its song. */
export const isNow = (path: string) => ["now", "shared"].includes(pageOf(path)?.name ?? "");
/** Where a song's lyrics are written and put in time. What invited people change there is a suggestion (D145). */
export const lyricsPage = (song: string) => `/lyrics/${song}`;
/** One report, with the lyrics now and after a yes beside each other (D165). */
export const reportPage = (id: string) => `/reports/${id}`;
export const artistPage = (name: string) => `/artists/${encodeURIComponent(name)}`;
