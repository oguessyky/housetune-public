import type { Stretch } from "./align.ts";
import type { Line } from "./lrc.ts";
import { singing } from "./singing.ts";

/** A pause this long, in seconds, is shown. In a shorter one a singer is only breathing. */
export const BREAK = 6;
/** `gone`: when each of its three dots goes, the right one first. */
export type Pause = { from: number; until: number; gone: [number, number, number] };
/** The dots count into the singing: one goes every second, and the last as it starts. */
const COUNT = 1;

const HUM = 0.6;           // seconds: less than this is a breath or a noise
const UP_TO = 1.5;         // a voice that sets in this close before a line belongs to it

/** When nobody sings, for as long as a break. `sung` is where the singer alone is heard; without it the lines have to tell. */
export function pausesIn(lines: Line[], sung: Stretch[] | null = null): Pause[] {
  const all: Pause[] = [], add = (from: number, until: number) => { if (until - from >= BREAK) all.push({ from, until, gone: [until - 2 * COUNT, until - COUNT, until] }); };
  let ended = 0;
  for (const line of lines) {
    if (!line.text) continue;
    let from = ended;
    for (const [a, b] of sung ?? []) {
      if (b <= from || a >= line.time || b - a < HUM) continue;
      if (a > from) add(from, line.time - a < UP_TO ? line.time : a);
      from = line.time - a < UP_TO && a > from ? line.time : b;
    }
    add(from, line.time);
    ended = Math.max(ended, Math.min(line.time + 12, singing(line.text, line.time, Infinity, line.words).at(-1)?.to ?? line.time));
  }
  return all;
}

/** Which of a pause's three dots are still there. */
export const dotsAt = (time: number, gone: Pause["gone"]): boolean[] => [2, 1, 0].map((i) => time < gone[i]);

/** The lines with the pauses between them that the server told, as lines without words that know until when nobody sings. */
export function withBreaks(lines: Line[], pauses: Pause[] = []): Line[] {
  const inside = (time: number) => pauses.some((p) => time >= p.from - 0.5 && time <= p.until);
  return [...lines.filter((l) => l.text || !inside(l.time)), ...pauses.map((p): Line => ({ time: p.from, text: "", until: p.until, gone: p.gone }))].sort((a, b) => a.time - b.time || (a.until ? -1 : 0) - (b.until ? -1 : 0));
}
