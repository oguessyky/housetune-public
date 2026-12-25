import { riseIn, windowAt, type Taught } from "./learn-lines.ts";
import type { Line, TimedWord } from "./lrc.ts";
import { piecesOf } from "./singing.ts";

// The AI is given a song's words and says when each is sung (D53). Here that becomes lines in time.

/** For each line with words in it: how sure the AI is that it is sung there, and when each word is. */
export type Told = { sure: number; words: [text: string, from: number, to: number, sure: number][] };
/** Raised when lines are put in time in a better way. What the AI told is kept, so it is not asked again. */
export const PLACED_BY = 7;

const SURE = 0.3, MAYBE = 0.15, CLOSE = 0.25, LONE = 3;
const CONFIRMED = 0.35;    // how sure it has to be of a line nobody heard, in a version that goes its own way
const middle = (of: number[]) => [...of].sort((a, b) => a - b)[of.length >> 1];

export function toldIn(answer: unknown, lines: number): Told[] {
  const { lines: all } = (answer ?? {}) as { lines?: unknown };
  if (!Array.isArray(all) || all.length !== lines) throw new Error("not one answer for each line");
  return all.map(({ sure, words }: { sure?: unknown; words?: unknown }) => {
    if (!Number.isFinite(sure) || !Array.isArray(words)) throw new Error("a line is not one");
    return { sure: sure as number, words: words.slice(0, 500).map((w) => {
      const [text, from, to, p] = w as unknown[];
      if (typeof text !== "string" || ![from, to, p].every(Number.isFinite)) throw new Error("a word is not one");
      return [text, from, to, p] as Told["words"][number];
    }) };
  });
}

const SILENT = 1;          // seconds before the voice, from which on a word was not sung there
/** The first words of a line are sometimes stretched over the pause before it. They go to where the voice sets in. */
export function outOfSilence(told: Told[], sung: [from: number, to: number][] | null): Told[] {
  return told.map((t) => {
    const [from, end] = [t.words[0]?.[1], t.words.at(-1)?.[2]];
    if (from === undefined || !sung || sung.some(([a, b]) => from >= a - SILENT && from < b)) return t;
    const start = sung.find(([a, b]) => a > from && b - a >= 0.4)?.[0];
    if (start === undefined || start >= end!) return t;
    const early = t.words.filter((w) => w[1] < start).length, room = Math.min(0.2, ((t.words[early]?.[1] ?? end!) - start) / early);
    if (room < 0.02) return t;
    return { ...t, words: t.words.map(([text, a, b, p], i) => (i < early ? [text, start + i * room, i === early - 1 ? Math.max(b, start + (i + 1) * room) : start + (i + 1) * room, p] : [text, a, b, p])) };
  });
}

/** What cannot be sung like that: a line's first words far before the rest of it go to the rest, and a line that
 *  is all in one instant, or all but its first word, was not heard: that is where the searched sound ended. `times`: about where each line is, as far as that was known before. */
export function gathered(told: Told[], times: number[] = []): Told[] {
  return told.map((t, line) => {
    const { words } = t, n = words.length;
    if (n >= 4 && (words.at(-1)![1] - words[0][1] < 0.3 || words.at(-1)![1] - words[1][1] < 0.05 * (n - 2))) return { ...t, sure: Math.min(t.sure, 0.1) };
    for (let i = Math.floor(n / 2); i > 0; i--) {
      const sure = words.slice(0, i).reduce((s, w) => s + w[3], 0) / i;
      const gap = words[i][1] - words[i - 1][2], each = Math.min(0.25, (words[i][1] - words[i - 1][1] - 0.1) / i), from = words[i][1] - i * each, near = Math.abs(times[line] - from) + 1 < Math.abs(times[line] - words[0][1]);
      if (gap < (sure < 0.35 || near ? 1.8 : 4) && !(near && words[i][1] - words[i - 1][1] > 5.5)) continue;
      return { ...t, words: words.map(([text, a, b, p], k) => (k < i ? [text, from + k * each, from + (k + 1) * each, p] : [text, a, b, p])) };
    }
    return t;
  });
}

/** When each piece of a line is sung. The AI cuts words its own way, so they are matched letter by letter. */
function piecesAt(text: string, words: Told["words"], from: number): TimedWord[] {
  const letters: number[] = [];
  for (const [word, a, b] of words) { const all = [...word.replace(/\s/g, "")]; all.forEach((_, i) => letters.push(a + ((b - a) * i) / all.length)); }
  let at = 0, last = from;
  return piecesOf(text).map((piece, i) => {
    const time = i ? Math.max(last, letters[at] ?? last) : from;
    at += [...piece.replace(/\s/g, "")].length; last = time;
    return { text: piece, at: time };
  });
}

/** Lines beside what the AI told of them. `written`: people wrote the times for this very recording, all of them `off` by the same. */
/** Lines are sung in the order they are written in: of those that were heard, the ones that fit that order best, and where they were known to be. A line that comes twice is easily heard in its other place. No line starts while the one before it has only begun, and two or three words far from their place tell nothing. */
function inOrder(heard: { line: Line; at: number | null; sure: number; words: Told["words"] }[]): Set<unknown> {
  const off = heard.length ? middle(heard.map((h) => h.at! - h.line.time)) : 0, far = (h: (typeof heard)[number]) => h.words.length <= 3 && Math.abs(h.at! - h.line.time - off) > 3;
  heard = heard.filter((h) => !far(h));
  const worth = heard.map((h) => (h.sure * h.words.length) / (1 + Math.abs(h.at! - h.line.time - off) / 2)), best = worth.map((sum) => ({ sum, from: -1 }));
  heard.forEach((h, i) => heard.slice(0, i).forEach((b, k) => { const sum = best[k].sum + worth[i]; if (b.at! + b.words.length * 0.1 <= h.at! && sum > best[i].sum) best[i] = { sum, from: k }; }));
  const kept = new Set<unknown>();
  for (let i = best.reduce((top, b, k) => (b.sum > best[top].sum ? k : top), 0); i >= 0 && best[i]; i = best[i].from) kept.add(heard[i]);
  return kept;
}

function compared(lines: Line[], told: Told[], snap: (time: number) => number) {
  let n = 0;
  const each: { line: Line; no: number; sure: number; words: Told["words"]; at: number | null; by?: number }[] = lines.map((line) => { const no = line.text ? n++ : -1, t = told[no], use = t && t.sure >= SURE && t.words.length; return { line, no, sure: t?.sure ?? 0, words: t?.words ?? [], at: use ? snap(t.words[0][1]) : null }; });
  const fits = inOrder(each.filter((e) => e.at !== null));
  for (const e of each) if (!fits.has(e)) e.at = null;
  const heard = each.filter((e) => e.at !== null).map((e) => e.at! - e.line.time), usual = heard.length ? middle(heard) : 0;
  const written = heard.length >= Math.max(4, n * 0.4) && heard.filter((o) => Math.abs(o - usual) < 0.5).length >= heard.length * 0.75;
  // one that is far from where the lines before and after it agree to be was not heard there, however surely: it goes with them (`by`)
  for (;;) {
    const all = each.filter((e) => e.at !== null), away = (e: (typeof each)[number], by: number) => Math.abs(e.at! - e.line.time - by);
    const [lone] = all.flatMap((e) => { const by = around(all, e.no, 1.5, 4); return by !== null && away(e, by) > LONE ? [{ e, by, far: away(e, by) }] : []; }).sort((a, b) => b.far - a.far);
    if (!lone) break;
    lone.e.at = null; lone.e.by = lone.by;
  }
  const offs = each.filter((e) => e.at !== null).map((e) => e.at! - e.line.time);
  return { each, off: offs.length ? middle(offs) : 0, written };
}

/** How far off the lines around one are, when most of them say the same: the nearest three on each side. */
function around(known: { no: number; at: number | null; line: Line }[], no: number, close = 0.5, least = 5): number | null {
  const i = known.findIndex((k) => k.no >= no), offs = [...known.slice(Math.max(0, i - 3), i), ...known.slice(i + 1, i + 4)].map((k) => k.at! - k.line.time), off = middle(offs);
  return offs.length >= least && offs.filter((o) => Math.abs(o - off) < close).length >= 4 ? off : null;
}

/** What a song teaches about where lines start: times that people wrote for it, or that a listener moved by hand. */
export function taughtBy(song: string, before: Line[], told: Told[], windows: (line: number) => Uint8Array | null, shown: Line[], shift: number): Taught[] {
  const near = (t: Told, line: number) => { const w = windows(line); return t.words[0][1] + (w ? riseIn(w) : 0); }, byStart = new Map(told.map((t, i) => [t.words[0]?.[1], near.bind(null, t, i)]));
  const { each, off, written } = compared(before, told, (time) => byStart.get(time)?.() ?? time);
  return each.flatMap(({ line, no, words, at }) => {
    const window = at === null ? null : windows(no);
    if (!window) return [];
    const from = words[0][1], moved = shift && shown.find((l) => l.text === line.text && Math.abs(l.time - from) < 0.7);
    if (moved) return [{ song, window, start: moved.time + shift - from, weight: 3 }];
    return written && !shift && Math.abs(line.time + off - at!) < 0.5 ? [{ song, window, start: line.time + off - from, weight: 1 }] : [];
  });
}

/**
 * Lines where they are sung. Times someone wrote for this very recording are better than a listener's, so they stay and are
 * only moved together; `all`: the words are this recording's own, so none is left out. In another version each line goes where its words are. `snap` finds the start of a phrase close by.
 */
export function placeLines(lines: Line[], told: Told[], snap: (time: number) => number, all = false): Line[] {
  const { each, off, written } = compared(lines, told, snap);
  const move = written ? off : 0, not = (e: (typeof each)[number]) => !all && !!e.line.maybe && e.sure < CONFIRMED, out: (Line & { sure: number; stays: boolean; heard: boolean })[] = [], known = each.filter((e) => e.at !== null);
  for (const { line: { maybe: _, ...line }, no, sure, words, at, by: beside } of each.filter((e) => !not(e))) {
    // a line of a word or two is easily heard in another place, most of all when it comes several times
    const by = words.length && sure >= SURE && (words.length <= 3 || piecesOf(line.text).length <= 2) ? around(known, no) : null;
    if (by !== null && Math.abs((at ?? words[0][1]) - line.time - by) > 0.6) {
      const time = Math.max(0, line.time + by), late = time - words[0][1];
      out.push({ time, text: line.text, words: piecesAt(line.text, words.map(([w, a, b, p]) => [w, a + late, Math.min(b, a + 1) + late, p]), time), sure, stays: true, heard: true });
    } else if (at !== null) { const time = Math.max(0, written && Math.abs(at - line.time - off) < 0.6 ? line.time + off : at); out.push({ time, text: line.text, words: piecesAt(line.text, words, time), sure, stays: true, heard: true }); }
    else if (beside !== undefined) out.push({ ...line, time: Math.max(0, line.time + beside), ...(line.words && { words: line.words.map((w) => ({ ...w, at: Math.max(0, w.at + beside) })) }), sure, stays: true, heard: false });
    else if (written || all || line.words || (line.text ? sure >= MAYBE : true)) out.push({ ...line, time: Math.max(0, line.time + move), ...(line.words && { words: line.words.map((w) => ({ ...w, at: Math.max(0, w.at + move) })) }), sure, stays: written || all, heard: false });
  }
  // a line the AI was not sure of stays between the ones it is written between
  for (let i = 0; i < out.length; i++) {
    if (out[i].heard) continue;
    const to = out.findIndex((l, n) => n > i && l.heard), before = out[i - 1], run = out.slice(i, to < 0 ? out.length : to), until = out[to]?.time;
    if (until === undefined) break;
    if ((before?.time ?? -1) < until && run.some((l) => l.time >= until || l.time <= (before?.time ?? -1))) {
      const end = before?.words?.at(-1)?.at ?? before?.time ?? 0, after = end < until - 0.3 * (run.length + 1) ? end : before?.time ?? 0, from = Math.max(after, until - 4 * (run.length + 1));
      run.forEach((l, k) => { const time = from + ((until - from) * (k + 1)) / (run.length + 1), by = time - l.time; l.time = time; l.words = l.words?.map((w) => ({ ...w, at: w.at + by })); });
    }
    i = to;
  }
  const done: typeof out = [];
  for (const l of out.sort((a, b) => a.time - b.time)) {
    const last = done.at(-1);
    if (!last || l.time - last.time >= CLOSE) done.push(l);
    else if (l.stays && last.stays) { const time = last.time + CLOSE; done.push({ ...l, time, words: l.words?.map((w) => ({ ...w, at: Math.max(time, w.at) })) }); }      // both were heard, or written for this recording
    else if (l.stays || (!last.stays && l.sure > last.sure)) done[done.length - 1] = l;
  }
  return done.map(({ sure: _, stays: __, heard: ___, ...l }) => l);
}

/** Where a voice sets in, if it does so close to a time; else that time. */
export const onsetNear = (sound: Int16Array, rate: number) => (time: number) => time + riseIn(windowAt(sound, rate, time));
