import { creditsOf } from "./credits.ts";
import { namesIn } from "./lyrics.ts";
import { inSimple } from "./simple.ts";

// Another version of a song in the same collection: the short one of a video, a live one (D152). What was written for the one helps the other.

type Named = { id: string; title: string; artist: string };
const fold = (text: string) => inSimple(text.normalize("NFKC").toLowerCase()).replace(/[^\p{L}\p{N}]/gu, "");
const singersOf = (s: Named) => creditsOf(s.artist).map(fold).filter(Boolean);
/** The names a song goes by. Its singer's own name stands in many titles, and is none. */
const callsOf = (s: Named) => { const singers = singersOf(s); return namesIn(s.title).map(fold).filter((n) => n.length > 1 && !singers.includes(n)); };

/** The songs with a name and a singer in common with this one. Whether they share their words is told by what is heard. */
export function versionsOf<S extends Named>(song: Named, songs: S[]): S[] {
  const names = callsOf(song), singers = singersOf(song);
  if (!names.length || !singers.length) return [];
  return songs.filter((s) => s.id !== song.id && singersOf(s).some((n) => singers.includes(n)) && callsOf(s).some((n) => names.includes(n)));
}
