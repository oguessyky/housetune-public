import type { Heard } from "./align.ts";
import { changedIn, pairsIn, piecesOf, type Change, type Piece } from "./fix.ts";
import { parseLyrics, toLrc, type Line } from "./lrc.ts";
import { wordsIn, type FoundLyrics } from "./lyrics.ts";
import { inSimple } from "./simple.ts";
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

const CLEARLY = 1.05;
/** What a report is compared with: the published words when they have clearly more of what is heard than those that would be shown. Else words that are lacking in the video would never be told (D167). */
export function fuller(found: FoundLyrics | null, published: FoundLyrics | null, heard: Heard[]): FoundLyrics | null {
  if (published?.source !== "lrclib" || !published.raw) return found;
  const has = (raw: string) => wordsIn(parseLyrics(raw).timed ?? [], heard);
  return !found?.raw || has(published.raw) > has(found.raw) * CLEARLY ? published : found;
}

const fold = (text: string | null) => (text ?? "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const APART = 15, SHARE = 0.5, LOSES = 0.9;      // seconds that a line lies at most from where it is shown; how much of the shorter of two lines both have when they are one; how much of a line has to be left when words are missing
/**
 * The lyrics with the words of this part taken from others. They are compared by their words, since each has them in lines of its own: words that are there stay in their lines, with their times.
 * A line that lacks some is made whole, and a new one is put in time with the lines beside it. `keep`: none is taken out. `heard`: those that were heard, whose time is right already.
 */
export function replaced(shown: string, found: string, from: number, to: number, keep = false, heard: (l: Line) => boolean = () => false): string {
  const old = parseLyrics(shown).timed, now = parseLyrics(found).timed?.filter((l) => l.text);
  if (!now) return shown;
  if (!old) return found;
  type One = Piece & { line: number; time: number };
  const spread = (lines: Line[]) => lines.map((l, line) => piecesOf(l.text).map((p): One => ({ ...p, is: inSimple(p.is), line, time: l.time }))), [a, b] = [spread(old), spread(now)], [flatA, flatB] = [a.flat(), b.flat()];
  const pairs = pairsIn(flatA, flatB, (x, y) => x.is === y.is && Math.abs(x.time - y.time) < APART).map(([i, j]) => [flatA[i], flatB[j]] as const);
  // which line of the shown ones each word of the found ones belongs to
  const both = new Map<string, number>(), key = (x: One, y: One) => `${x.line} ${y.line}`; for (const [x, y] of pairs) both.set(key(x, y), (both.get(key(x, y)) ?? 0) + 1);
  const whose = new Map(pairs.filter(([x, y]) => both.get(key(x, y))! >= SHARE * Math.min(a[x.line].length, b[y.line].length)).map(([x, y]) => [y, x]));
  type Part = { /** The found line it is of, and whether it begins it. */ of: number; first: boolean; text: string; pieces: One[] };
  const parts = new Map<number, Part[]>(), alone: number[] = [];
  b.forEach((pieces, of) => {
    let last = pieces.map((p) => whose.get(p)?.line).find((l) => l !== undefined);
    if (last === undefined) { alone.push(of); return; }
    const cuts: { line: number; pieces: One[] }[] = [];
    for (const p of pieces) { last = whose.get(p)?.line ?? last; if (cuts.at(-1)?.line === last) cuts.at(-1)!.pieces.push(p); else cuts.push({ line: last, pieces: [p] }); }
    cuts.forEach((c, k) => parts.set(c.line, [...(parts.get(c.line) ?? []), { of, first: !k, text: now[of].text.slice(k ? c.pieces[0].from : 0, cuts[k + 1]?.pieces[0].from).trim(), pieces: c.pieces }]));
  });
  /** How much later the lines around it are shown than they were found, by those that begin with the same word. */
  const lags = [...parts].flatMap(([line, [p]]) => (p.first && whose.get(p.pieces[0]) === a[line][0] && !heard(now[p.of]) ? [{ of: p.of, by: old[line].time - now[p.of].time }] : []));
  const timeOf = (of: number) => { const [near] = [...lags].sort((x, y) => Math.abs(x.of - of) - Math.abs(y.of - of)); return now[of].time + (heard(now[of]) ? 0 : near?.by ?? 0); };
  const inside = (time: number) => time >= from && time <= to, out: Line[] = [];
  old.forEach((l, i) => {
    const mine = parts.get(i);
    if (!l.text || !inside(l.time)) { out.push(l); return; }
    if (!mine) { if (keep) out.push(l); return; }
    const pieces = mine.flatMap((p) => p.pieces), text = mine.map((p) => p.text).join(" ");
    if (pieces.map((p) => p.is).join(" ") === a[i].map((p) => p.is).join(" ") || (keep && pieces.length < a[i].length * LOSES)) { out.push(l); return; }
    const begins = pieces.findIndex((p) => whose.get(p)?.line === i), before = whose.get(pieces[begins]) === a[i][0] ? begins : begins - a[i].indexOf(whose.get(pieces[begins])!);      // words that stand before its first one
    out.push({ time: before > 0 && mine[0].first ? Math.min(l.time, Math.max(timeOf(mine[0].of), (old[i - 1]?.time ?? -1) + 0.1)) : l.time, text });
  });
  for (const of of alone) { const time = timeOf(of); if (b[of].length && inside(time)) out.push({ time, text: now[of].text }); }
  return toLrc(out.sort((x, y) => x.time - y.time));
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
