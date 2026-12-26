import { pinyin } from "pinyin-pro";
import type { Line } from "./lrc.ts";
import { piecesOf } from "./singing.ts";
import { voiced, type Stretch } from "./align.ts";
import { inSimple, isSimple } from "./simple.ts";

// Below a video there are often its lyrics, between links and thanks. Whether they are what is sung is told by lib/lyrics.ts.

const LEAST = 8;           // lines, before it is more than a few sentences
const OWNED = /版[权權]所有|未[经經](许可|許可|授[权權])|無断(転載|使用)|all rights reserved|[©℗]/i;
const isLine = (line: string) => !OWNED.test(line) && /\p{L}/u.test(line) && piecesOf(line).length <= 40 && line.length <= 100 && !/https?:|www\.|[@#▶►]|^[【\[].*[】\]]$|^[^:：]{1,24}[:：]/u.test(line);

const HEADING = /^[【\[][^】\]]*[】\]]$/u;      // who sings a part, or which part it is
/** The parts of a video's description that are written like lyrics, each without its empty lines. A heading in brackets does not end one (D155), but what stands under each is given by itself as well. */
export function lyricsIn(description: string): string[] {
  const parts: string[][][] = [[[]]];
  for (const line of description.split(/\r?\n/).map((l) => l.trim())) if (HEADING.test(line)) parts.at(-1)!.push([]); else if (isLine(line)) parts.at(-1)!.at(-1)!.push(line); else if (line) parts.push([[]]);
  const all = parts.map((p) => p.flat()).filter((p) => p.length >= LEAST), each = parts.flat().filter((p) => p.length >= LEAST);
  return [...new Set([...(all.length > 1 ? [all.flat()] : []), ...all, ...each].map((p) => p.join("\n")))];      // a medley has one for each song
}

/** Whether what was read from a video's picture are these same words, which its makers typed below it (D155): then a line there that nobody understood is sung in it all the same, and nothing is misread. `parts` are the
 *  stretches where none of them was understood: other words that stand there belong to a version of its own (D126). */
export function typedFor(typed: Line[], drawn: Line[], parts: Stretch[]): boolean {
  const own = typed.filter((l) => l.text).map((l) => soundsOf(l.text)), other = drawn.filter((d) => { const is = soundsOf(d.text); return !own.some((o) => stands(is, o)); });
  const inside = (l: Line) => parts.some(([a, b]) => l.time > a - 1 && l.time < b), strange = other.filter(inside).length;
  return drawn.length >= 6 && other.length <= drawn.length * 0.4 && (strange < 2 || strange < drawn.filter(inside).length / 3);
}

const PIECES = 6;          // seconds from the first piece of a line to its last, where a picture shows it bit by bit
/** The typed lines at the times the picture shows them, and which of them it shows: it may cut a line in two, misread some of it, or show another one beside it. One it does not show stands between its neighbours. `had`: what the picture shows of them.
 *  `whole`: all that stood in the picture at a line, where some of it was taken for a sign. */
export function timesShown(typed: Line[], drawn: Line[], whole: Map<Line, string> = new Map()): { lines: Line[]; shown: Line[]; had: Set<Line> } {
  const its = typed.filter((l) => l.text), n = its.length, m = drawn.length, [say, are] = [its, drawn].map((of) => of.map((l) => soundsOf(whole.get(l) ?? l.text))), best = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
  const like = (i: number, j: number) => (are[j].length && say[i].length && (stands(are[j], say[i]) || stands(say[i], are[j])) ? 1 - Math.min(60, Math.abs(its[i].time - drawn[j].time)) / 1000 : 0);      // of a line that comes twice, the one close by
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) { const is = like(i, j); best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], is && best[i + 1][j + 1] + is); }
  const at = new Map<number, number>();
  for (let i = 0, j = 0, free = 0; i < n && j < m;) if (best[i][j] === best[i + 1][j]) i++; else if (best[i][j] === best[i][j + 1]) j++; else {
    let first = j; while (first > free && drawn[j].time - drawn[first - 1].time < PIECES && like(i, first - 1)) first--;
    at.set(i++, drawn[first].time); free = ++j;
  }
  const known = [...at.keys()], lines = its.map((l, i): Line => {
    if (at.has(i)) return { time: at.get(i)!, text: l.text };
    const a = known.findLast((k) => k < i), b = known.find((k) => k > i);
    return { time: a !== undefined && b !== undefined ? at.get(a)! + ((at.get(b)! - at.get(a)!) * (i - a)) / (b - a) : l.time + (a !== undefined || b !== undefined ? at.get(a ?? b!)! - its[a ?? b!].time : 0), text: l.text };
  });
  return { lines, shown: known.map((i) => lines[i]), had: new Set(drawn.filter((d, j) => known.some((i) => Math.abs(lines[i].time - d.time) < PIECES && like(i, j)))) };
}

/** Lyrics that someone wrote for this very recording: a line that was not understood is sung all the same, so it is put
 *  between the ones that were. `written` has every line with about its time, `heard` those that were found in the recording. */
export function everyLine(written: Line[], heard: Line[], sung: Stretch[] | null): Line[] {
  const n = written.length, m = heard.length, most = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) most[i][j] = written[i].text === heard[j].text ? most[i + 1][j + 1] + 1 : Math.max(most[i + 1][j], most[i][j + 1]);
  const its = new Map<number, Line>();
  for (let i = 0, j = 0; i < n && j < m;) if (written[i].text === heard[j].text) its.set(i++, heard[j++]); else if (most[i + 1][j] >= most[i][j + 1]) i++; else j++;
  if (its.size < n * 0.6) return heard;                 // then it is not known well enough what these lines are
  const known = [...its.keys()], ends = (l: Line) => l.words?.at(-1)?.at ?? l.time, more: Line[] = [];
  written.forEach(({ text, time }, i) => {
    if (its.has(i) || !text) return;
    const a = known.findLast((k) => k < i), b = known.find((k) => k > i);
    if (a !== undefined && b !== undefined) {
      const from = Math.min(ends(its.get(a)!) + 0.3, its.get(b)!.time), room = its.get(b)!.time - from, way = (time - written[a].time) / Math.max(0.01, written[b].time - written[a].time);
      // lines that were never told apart are shared out by their number
      const at = from + room * Math.min(0.98, Math.max(0.02, b - a === 2 ? Math.min(way, 0.3) : (i - a - 0.8) / (b - a - 0.8)));
      more.push({ time: (sung && voiced(sung, at, from, its.get(b)!.time - 0.3)) ?? at, text });
      return;
    }
    const by = its.get(a ?? b!)!.time - written[a ?? b!].time, at = time + by;
    if (at >= 0 && sung?.some(([from, to]) => at >= from - 0.5 && at < to)) more.push({ time: at, text });      // before the first or after the last: only where someone sings
  });
  return [...heard, ...more].sort((a, b) => a.time - b.time).filter((l, i, all) => !i || l.time > all[i - 1].time);
}

/** What is left of a word when the letters are gone that a blurred picture takes for each other, or loses. */
const thick = (word: string) => word.replace(/[iljt1|!'"’]/gu, "");
const SMALL = new Set("a all as at be he i if in is it its me on so still the till to us we will".split(" "));
/** Words that were read from a picture, with the thin letters that it blurs put right by what was heard there: "wi" and "ioy" are "will" and "joy" (D141).
 *  Only a word that is heard nowhere in the song, and only when nothing but such letters is another: a listener is easily wrong too. */
export function spelled<T extends Line & { parts?: string[] }>(lines: T[], heard: { text: string; at: number; p?: number }[]): T[] {
  const plain = (w: string) => w.normalize("NFKC").toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""), ears = heard.map((h) => ({ at: h.at, p: h.p ?? 1, is: plain(h.text), text: h.text.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "") }));
  const known = new Set(ears.map((h) => h.is));
  return lines.map((line, i) => {
    const near = ears.filter((h) => h.p >= 0.5 && h.at > line.time - 1.5 && h.at < Math.min(lines[i + 1]?.time ?? Infinity, line.time + 12) + 1);
    const right = (of: string) => of.replace(/[\p{Script=Latin}\d|!'"’]*\p{Script=Latin}[\p{Script=Latin}\d|'"’]*/gu, (word) => {
      const is = plain(word), bare = thick(is);
      if (is === "l" && near.some((h) => h.is === "i")) return "I";
      if (!bare || known.has(is) || SMALL.has(is)) return word;
      const its = near.find((h) => h.is !== is && thick(h.is) === bare && Math.abs(h.is.length - is.length) <= 2)?.text;
      return its ? (/^\p{Lu}/u.test(word) ? its[0].toUpperCase() + its.slice(1) : its) : word;
    });
    const text = right(line.text);
    return text === line.text ? line : { ...line, text, ...(line.parts && { parts: line.parts.map(right) }) };
  });
}

const PACE = 1.6;
/**
 * What is read from a video without the stories, names and signs in it (D150). Lines that follow each other and of which none was heard are such, when it would take
 * far more time to sing them than there is singing, by the pace of the lines that were heard, and the AI heard much less there than they say.
 */
export function notTold(drawn: Line[], placed: Line[] | null, heard: { at: number; text: string }[], sung: Stretch[] | null): Line[] {
  const size = (l: { text: string }) => piecesOf(l.text).length, its = new Set(placed?.filter((l) => l.words).map((l) => l.text)), known = drawn.map((l) => its.has(l.text));
  const time = (from: number, to: number) => (sung ?? [[from, to] as Stretch]).reduce((n, [a, b]) => n + Math.max(0, Math.min(b, to) - Math.max(a, from)), 0), till = (i: number) => drawn[i + 1]?.time ?? drawn[i].time + 6;
  const paces = drawn.flatMap((l, i) => (known[i] ? [size(l) / Math.max(1, time(l.time, till(i)))] : [])).sort((a, b) => a - b), pace = paces[paces.length >> 1];
  if (paces.length < 4) return drawn;
  const out = new Set<Line>();
  for (let i = 0; i < drawn.length; i++) {
    if (known[i]) continue;
    let k = i; while (k + 1 < drawn.length && !known[k + 1]) k++;
    const run = drawn.slice(i, k + 1), says = run.reduce((n, l) => n + size(l), 0), from = drawn[i].time, to = till(k);
    if (says > 8 && says > pace * PACE * Math.max(1, time(from, to)) && heard.filter((h) => h.at > from - 0.5 && h.at < to).reduce((n, h) => n + size(h), 0) < says * 0.4) for (const l of run) out.add(l);
    i = k;
  }
  return drawn.filter((l) => !out.has(l));
}

const NEAR = 2;            // seconds a line may be from where it is shown, when the others are not
/**
 * Lines that were read from the song's own video, which shows each when it is sung (`shown`): one that was put far from there was heard wrongly, so it goes
 * back. Only where most lines that were heard are where they are shown: some videos show the next line early.
 */
export function whereShown(lines: Line[], shown: Line[]): Line[] {
  const n = lines.length, m = shown.length, best = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
  const like = (i: number, j: number) => (lines[i].text === shown[j].text ? 1 - Math.min(60, Math.abs(lines[i].time - shown[j].time)) / 1000 : 0);      // of a line that comes twice, the one close by
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], like(i, j) && best[i + 1][j + 1] + like(i, j));
  const at = new Map<Line, number>();
  for (let i = 0, j = 0; i < n && j < m;) if (best[i][j] === best[i + 1][j]) i++; else if (best[i][j] === best[i][j + 1]) j++; else at.set(lines[i++], shown[j++].time);
  const offs = lines.flatMap((l) => (l.words && at.has(l) ? [l.time - at.get(l)!] : [])).sort((a, b) => a - b), off = offs[offs.length >> 1];
  if (offs.length < 4 || offs.filter((o) => Math.abs(o - off) < NEAR * 0.75).length < offs.length * 0.75) return lines;
  return lines.map((l) => { const time = at.has(l) ? Math.max(0, at.get(l)! + off) : l.time; return Math.abs(l.time - time) > NEAR ? { time, text: l.text } : l; })
    .sort((a, b) => a.time - b.time).filter((l, i, all) => !i || l.time > all[i - 1].time);
}

/** A line as it sounds, piece by piece: a Chinese sign may be written in two ways, or be another one that sounds the same. A remark in brackets is left out. */
function soundsOf(text: string): string[] {
  const own = text.replace(/[(（[][^)）\]]*[)）\]]/gu, " ");
  return piecesOf(/[\p{L}\p{N}]/u.test(own) ? own : text).flatMap((p) => {
    const k = p.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
    return /^\p{Script=Han}+$/u.test(k) ? pinyin(inSimple(k), { toneType: "none", type: "array" }) : k ? [k] : [];
  });
}
/** How many pieces two lines have in common, in their order. */
function shared(a: string[], b: string[]): number {
  const row = new Uint16Array(b.length + 1);
  for (const one of a) for (let j = 1, last = 0; j <= b.length; j++) { const was = row[j]; row[j] = one === b[j - 1] ? last + 1 : Math.max(was, row[j - 1]); last = was; }
  return row[b.length];
}
const within = (a: string[], b: string[]) => a.length > 0 && b.length > 0 && ` ${b.join(" ")} `.includes(` ${a.join(" ")} `);
/** Whether two lines are the same words, also when one of them is a part of the other. */
const alike = (a: string[], b: string[]) => within(a, b) || within(b, a) || shared(a, b) >= Math.max(1, Math.max(a.length, b.length) * 0.6);
/** Whether most of a line stands in another one. */
const stands = (a: string[], b: string[]) => !a.length || alike(a, b) || shared(a, b) >= a.length * 0.6;

/**
 * Published lyrics with what they lack, from the words that stand in the song's own video, which come when they are sung (D128). `parts` are
 * the stretches where someone sings and no published line was understood; elsewhere a line has to be more than a word or two. The two have to say the same in the rest of the song: then the
 * video is right about these parts too, however badly the singer is understood. Null when it is not so, or nothing is lacking. `had` are lines
 * of the picture that are known to be among the published ones.
 */
export function mended(found: Line[], drawn: Line[], parts: Stretch[], had: Set<Line> = new Set()): Line[] | null {
  const ours = found.filter((l) => l.text).flatMap((line) => soundsOf(line.text).map((is, k) => ({ line, k, is, at: line.words?.[k]?.at ?? line.time + k * 0.35, used: false })));
  const lacking: Line[] = [], shown = new Map<Line, number>();
  let same = 0, other = 0;
  for (const d of drawn) {
    const { time, text } = d, its = soundsOf(text), near = ours.filter((o) => !o.used && o.at > time - 5 && o.at < time + 8), taken: typeof ours = [];
    for (let i = 0, from = 0; i < its.length; i++) { const k = near.findIndex((o, n) => n >= from && o.is === its[i]); if (k >= 0) { taken.push(near[k]); from = k + 1; } }
    if (!its.length) continue;
    if (taken.length >= its.length * 0.6) { same++; for (const o of taken) o.used = true; if (!taken[0].k) shown.set(taken[0].line, time); continue; }
    if (had.has(d)) { same++; for (const o of taken) o.used = true; continue; }
    if (ours.some((o) => o.at > time - 3 && o.at < time + 4)) other++;
    lacking.push({ time, text });
  }
  if (same < 6 || same < (same + other) * 0.7) return null;
  // a line that was heard at the wrong place, among others that sound like it, goes to where it is shown
  const moved = found.map((l) => (Math.abs((shown.get(l) ?? l.time) - l.time) > 3 ? { from: l, line: { time: shown.get(l)!, text: l.text } as Line } : { from: l, line: l }));
  const there = (at: number) => moved.some(({ line: l }) => l.text && at > l.time - 1.5 && at < Math.min(l.words?.at(-1)?.at ?? Infinity, l.time + soundsOf(l.text).length * (l.words ? 0.6 : 0.35)));
  const more = lacking.filter(({ time, text }) => parts.some(([from, to]) => time > from - 1 && time < to) || (soundsOf(text).length >= 3 && !there(time)));
  if (!more.length) return null;
  const known = new Set(ours.filter((o) => o.used).map((o) => o.line));
  const kept = moved.filter(({ from: l }) => !l.text || l.words || known.has(l) || !more.some((m) => Math.abs(m.time - l.time) < 4)).map((m) => m.line);      // a line of the first version, where this one sings another
  return [...kept, ...more].sort((a, b) => a.time - b.time);
}

/** Whether some of these lines are ones the song's own video shows, about when it does: then they are for this very recording, also where nobody understood the singer. */
export function givenBy(lines: Line[], drawn: Line[] | null): boolean {
  const is = (l: Line) => soundsOf(l.text).join(" ");
  return !!drawn && lines.filter((l) => l.text && drawn.some((d) => Math.abs(d.time - l.time) < 8 && is(d) === is(l))).length >= 3;
}

/** Published lyrics that fit, with the lines they skip: the subtitles of the song's own video have them (D103). Only one that stands between two
 *  lines both have, where the published ones have nothing, where someone sings, and where there is room. */
export function withMissing(found: Line[], written: Line[], sung: Stretch[] | null): Line[] {
  const theirs = written.filter((l) => l.text), ours = found.filter((l) => l.text), n = theirs.length, m = ours.length, [say, are] = [theirs, ours].map((of) => of.map((l) => soundsOf(l.text)));
  const same = say.map((a) => are.map((b) => alike(a, b))), most = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) most[i][j] = Math.max(most[i + 1][j], most[i][j + 1], same[i][j] ? most[i + 1][j + 1] + 1 : 0);
  if (most[0][0] < Math.max(4, Math.min(n, m) * 0.6)) return found;                 // other words, or a translation
  const both: [number, number][] = [];
  for (let i = 0, j = 0; i < n && j < m;) if (same[i][j] && most[i][j] === most[i + 1][j + 1] + 1) both.push([i++, j++]); else if (most[i + 1][j] >= most[i][j + 1]) i++; else j++;
  const more: Line[] = [], simple = isSimple(ours.map((l) => l.text).join(""));
  for (const [k, [i, j]] of both.entries()) {
    const [to, next] = both[k + 1] ?? [];
    if (to === undefined || to === i + 1 || next !== j + 1) continue;
    const a = ours[j], b = ours[next], pace = (b.time - a.time) / Math.max(0.01, theirs[to].time - theirs[i].time);
    let end = Math.max(a.time, a.words?.at(-1)?.at ?? 0) + 0.2;
    for (let t = i + 1; t < to; t++) {
      const { text, time } = theirs[t], at = Math.max(end, a.time + (time - theirs[i].time) * pace);
      if (!isLine(text) || /^[(（[].*[)）\]]$/u.test(text) || stands(say[t], are[j]) || stands(say[t], are[next]) || b.time - at < Math.max(0.6, piecesOf(text).length * 0.12)) continue;
      if (sung && !sung.some(([from, till]) => Math.min(till, b.time) - Math.max(from, at - 0.3) > 0.3)) continue;
      more.push({ time: at, text: simple ? inSimple(text) : text });
      end = at + 0.5;
    }
  }
  return more.length ? [...found, ...more].sort((x, y) => x.time - y.time) : found;
}
