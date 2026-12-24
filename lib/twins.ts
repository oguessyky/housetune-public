import { creditsOf } from "./credits.ts";
import { inSimple } from "./simple.ts";

// The same song brought in twice (D114): its name without what says it is a video, one singer in common, and as long, give or take a little.

type Known = { id: string; title: string; artist: string; duration: number | null };
const CLOSE = 3;      // seconds
// only what says how it is shown, and the number that a second file of the same name gets (lib/place.ts). What makes it another recording stays: live, remix, instrumental, cover
const SHOWN_AS = /\(\d\)\s*$|\b(official|music video|lyrics?( video)?|audio|video|mv|m\/v|visuali[sz]er|hd|hq|4k)\b|官方|高清|完整版|動態|动态|歌詞|歌词|字幕|公式/gi;
const fold = (text: string) => inSimple(text.normalize("NFKC").toLowerCase()).replace(/[^\p{L}\p{N}]/gu, "");
const nameOf = (title: string) => fold(title.normalize("NFKC").replace(SHOWN_AS, " "));
const pair = (a: string, b: string) => (a < b ? `${a} ${b}` : `${b} ${a}`);

/** Songs that seem to be one, together. `apart`: pairs that someone said are different; they are shown again only beside a new one. */
export function twinsIn<S extends Known>(songs: S[], apart: [string, string][]): S[][] {
  const known = new Set(apart.map(([a, b]) => pair(a, b))), named = new Map<string, S[]>();
  for (const s of songs) { const name = s.duration ? nameOf(s.title) : ""; if (name) named.set(name, [...(named.get(name) ?? []), s]); }
  return [...named.values()].flatMap((all) => {
    if (all.length < 2) return [];
    const left = [...all].sort((a, b) => a.duration! - b.duration!), groups: S[][] = [];
    const sings = new Map(left.map((s) => [s, creditsOf(s.artist).map(fold).filter(Boolean)])), like = (a: S, b: S) => { const [x, y] = [sings.get(a)!, sings.get(b)!]; return !x.length || !y.length || x.some((n) => y.includes(n)); };
    while (left.length) {
      const first = left.shift()!, group = [first];
      for (let i = 0; i < left.length;) if (left[i].duration! - first.duration! <= CLOSE && group.every((s) => like(s, left[i]))) group.push(...left.splice(i, 1)); else i++;
      if (group.some((a, i) => group.slice(i + 1).some((b) => !known.has(pair(a.id, b.id))))) groups.push(all.filter((s) => group.includes(s)));
    }
    return groups;
  });
}
