import type { Heard } from "./align.ts";
import { changedIn, type Change } from "./fix.ts";
import { parseLyrics, toLrc, type Line } from "./lrc.ts";
import type { Told } from "./timing.ts";

// What somebody says is wrong is looked at again before the admin sees it (D161): that part is listened to anew, or the whole song. No server parts in here.

const PART = 45, BEFORE = 20, STEP = 37;      // seconds: how long one listening is, how much of it lies before the place, and how far the next one begins
/** What to listen to: around the place, or all of it in pieces that overlap. */
export function partsFor(at: number | null, length: number): [from: number, to: number][] {
  if (at !== null) { const from = Math.max(0, Math.min(at - BEFORE, length - PART)); return [[from, Math.min(length, from + PART)]]; }
  const all: [number, number][] = [];
  for (let from = 0; ; from += STEP) { all.push([from, Math.min(length, from + PART)]); if (from + PART >= length) return all; }
}
const NEAR = 0.6;
/** What was heard before, and from now only what stands where nothing was heard. */
export const fresh = <T extends Heard>(before: T[], now: T[]): T[] => [...before, ...now.filter((n) => !before.some((b) => Math.abs(b.at - n.at) < NEAR))].sort((a, b) => a.at - b.at);

const fold = (text: string | null) => (text ?? "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const PAIR = 1.5;      // seconds that two lines are apart at most to be the same one with other words
/** The lyrics with the words of this part taken from others. A line that stays keeps its time, and a new one is put in time with the lines beside it. `keep`: none is taken out. `heard`: those that were heard, whose time is right already. */
export function replaced(shown: string, found: string, from: number, to: number, keep = false, heard: (l: Line) => boolean = () => false): string {
  const old = parseLyrics(shown).timed, now = parseLyrics(found).timed?.filter((l) => l.text);
  if (!now) return shown;
  if (!old) return found;
  const [a, b] = [old.map((l) => fold(l.text)), now.map((l) => fold(l.text))], long = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1)), stays = new Map<number, number>();
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) long[i][j] = a[i] === b[j] ? long[i + 1][j + 1] + 1 : Math.max(long[i + 1][j], long[i][j + 1]);
  for (let i = 0, j = 0; i < a.length && j < b.length;) if (a[i] === b[j]) stays.set(j++, i++); else if (long[i + 1][j] >= long[i][j + 1]) i++; else j++;
  /** How much later the lines around it are shown than they were found. */
  const later = (j: number) => { const [near] = [...stays].sort(([x], [y]) => Math.abs(x - j) - Math.abs(y - j)); return near ? old[near[1]].time - now[near[0]].time : 0; };
  const inside = (time: number) => time >= from && time <= to, still = new Set(stays.values()), gone = new Set(old.flatMap((l, i) => (l.text && inside(l.time) && !still.has(i) ? [i] : []))), out = new Map(old.entries()), more: Line[] = [];
  now.forEach((l, j) => {
    const by = heard(l) ? 0 : later(j), time = l.time + by;
    if (stays.has(j) || !inside(time)) return;
    const was = [...gone].find((i) => Math.abs(old[i].time - time) < PAIR);
    if (was !== undefined) { gone.delete(was); out.set(was, { time: old[was].time, text: l.text }); } else more.push({ time, text: l.text });
  });
  if (!keep) for (const i of gone) out.delete(i);
  return toLrc([...out.values(), ...more].sort((x, y) => x.time - y.time));
}
/** What is different in the words; that a line begins a little later is not told. */
export const wordsOnly = (before: string, after: string): Change[] => changedIn(before, after).filter((c) => c.by === undefined && fold(c.was) !== fold(c.now));

const SURE = 0.5, MOVED = 0.6;
/** The lines where they were surely heard, when that is somewhere else and they stay in their order. */
export function retimed(lines: Line[], told: { sure: number; words: Told["words"] }[]): Line[] {
  const wants = lines.map((l, i) => { const at = told[i]?.sure >= SURE ? told[i].words[0]?.[1] : undefined; return at !== undefined && Math.abs(at - l.time) >= MOVED ? at : l.time; });
  let last = -1;
  return lines.map((l, i) => {
    const by = wants[i] - l.time, fits = wants[i] > last && wants[i] < (wants[i + 1] ?? Infinity);
    last = fits ? wants[i] : l.time;
    return fits && by ? { ...l, time: wants[i], ...(l.words && { words: l.words.map((w) => ({ ...w, at: w.at + by })) }) } : l;
  });
}
