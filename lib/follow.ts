import type { Hit, Rhythm } from "./rhythm.ts";

export type Three = [low: number, mid: number, high: number];
/** What the fluid is told for each frame, whether from a learned song or one heard as it plays. */
export type Sound = { beat: boolean; strength: number; bar: boolean; part: boolean; hits: Three; levels: Three };
export const SILENT: Sound = { beat: false, strength: 0, bar: false, part: false, hits: [0, 0, 0], levels: [0, 0, 0] };

const EARLY = 0.035;       // seconds: a swell takes this long to be seen, so it starts before its beat
const JUMP = 0.5;          // further than this between two frames was a jump to another place

function between<T extends { at: number }>(list: T[], from: number, to: number): T | undefined {
  let low = 0, high = list.length;
  while (low < high) { const mid = (low + high) >> 1; if (list[mid].at <= from) low = mid + 1; else high = mid; }
  return list[low]?.at <= to ? list[low] : undefined;
}

/** Plays a learned rhythm along with the song: `at` is told where the song is, each frame. */
export function follow(map: Rhythm) {
  let last: number | null = null;
  const parts = map.parts.map((at) => ({ at })), kinds: Hit[][] = [map.hits.low, map.hits.mid, map.hits.high];
  const levels = [map.levels.low, map.levels.mid, map.levels.high];
  return {
    at(time: number): Sound {
      const to = time + EARLY, from = last;
      last = to;
      const place = Math.max(0, time / map.step), n = Math.floor(place);
      const now = levels.map((l) => { const a = l[n] ?? 0; return a + ((l[n + 1] ?? a) - a) * (place - n); }) as Three;
      if (from === null || to < from || to - from > JUMP) return { ...SILENT, levels: now };
      const beat = between(map.beats, from, to);
      return { beat: !!beat && beat.strength > 0.12, strength: beat?.strength ?? 0, bar: !!beat?.bar, part: !!between(parts, from, to),
        hits: kinds.map((k) => between(k, from, to)?.strength ?? 0) as Three, levels: now };
    },
  };
}
