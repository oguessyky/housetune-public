import { pinyin } from "pinyin-pro";
import { toLrc, type Line, type TimedWord } from "./lrc.ts";
import { piecesOf } from "./singing.ts";

/** A word as it was heard in the recording: its time can be trusted, its spelling cannot. */
export type Heard = { text: string; at: number; p?: number };
/** `captions`: YouTube wrote it down, and not the listening AI. */
export type By = { by?: "captions" };

const key = (text: string) => text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const isHan = (k: string) => /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(k);

const spoken = new Map<string, string>();
/** How a word is compared in these lyrics. In Chinese ones a sign has its sound after it: it may be written the traditional
 *  or the simple way, and a listener often writes another one that sounds the same. */
function keysFor(texts: string[]): (text: string) => string {
  if (texts.some((t) => /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(t)) || !texts.some((t) => /\p{Script=Han}/u.test(t))) return key;
  return (text) => {
    const k = key(text);
    if (!/^\p{Script=Han}$/u.test(k)) return k;
    if (!spoken.has(k)) spoken.set(k, k + pinyin(k, { toneType: "none" }));
    return spoken.get(k)!;
  };
}
/** What was heard, sign by sign where words are written without spaces. */
const earsOf = (heard: Heard[], keyed: (text: string) => string) => heard.flatMap((h) => {
  const signs = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]{2,}$/u.test(h.text) ? [...h.text] : [h.text];
  return signs.map((s, n) => ({ at: h.at + n * 0.1, key: keyed(s) }));
}).filter((h) => h.key).slice(0, 5000);

/** How much two words are written the same, letter by letter. */
function spelledAlike(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + Number(a[i - 1] !== b[j - 1]));
    row = next;
  }
  return 1 - row[b.length] / Math.max(a.length, b.length, 1);
}
function likeness(a: string, b: string): number {
  if (a === b) return isHan(a) ? 0.8 : a.length < 3 ? 0.4 : 1;      // "the" and "I" are in every song
  if (isHan(a) && isHan(b)) return a.length > 1 && a.slice(1) === b.slice(1) ? 0.6 : 0;
  if (Math.min(a.length, b.length) < 4 || isHan(a) || isHan(b)) return 0;
  const like = spelledAlike(a, b);
  return like >= 0.6 ? like : 0;
}

/** Which heard word each written one is, in order, so that as much as possible fits. */
function pair(written: string[], heard: string[]): Map<number, number> {
  const n = written.length, m = heard.length, wide = m + 1, best = new Float32Array((n + 1) * wide), known = new Map<string, number>();
  const like = (i: number, j: number) => {
    const both = `${written[i]} ${heard[j]}`, had = known.get(both);
    if (had !== undefined) return had;
    const is = likeness(written[i], heard[j]);
    known.set(both, is);
    return is;
  };
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
    const is = like(i - 1, j - 1), at = i * wide + j;
    best[at] = Math.max(best[at - wide], best[at - 1], is ? best[at - wide - 1] + is : 0);
  }
  const pairs = new Map<number, number>();
  for (let i = n, j = m; i && j;) {
    const at = i * wide + j;
    if (best[at] === best[at - wide]) i--;
    else if (best[at] === best[at - 1]) j--;
    else { i--; j--; pairs.set(i, j); }
  }
  return pairs;
}

/** From when to when someone sings. */
export type Stretch = [from: number, to: number];

const SLIP = 0.9;          // seconds a listener may be off, when the lines around say something else
const BESIDE = 10, JUMP = 8, AGREE = 3;         // seconds
const middle = (of: number[]) => { const s = [...of].sort((a, b) => a - b), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };

const SKIP = 0.25;
/** The stretch of the written words that fits a stretch of heard ones best, wherever it is in the song. */
function part(written: string[], heard: string[]): { pairs: [number, number][]; fit: number } {
  const wide = heard.length + 1, best = new Float32Array((written.length + 1) * wide), from = new Uint8Array(best.length);
  let end = 0;
  for (let i = 1; i <= written.length; i++) for (let j = 1; j < wide; j++) {
    const at = i * wide + j, is = likeness(written[i - 1], heard[j - 1]);
    const ways = [0, best[at - wide] - SKIP, best[at - 1] - SKIP, is ? best[at - wide - 1] + is : 0], top = Math.max(...ways);
    best[at] = top; from[at] = ways.indexOf(top);
    if (top > best[end]) end = at;
  }
  const pairs: [number, number][] = [], fit = best[end];
  for (let at = end; from[at]; at -= from[at] === 1 ? wide : from[at] === 2 ? 1 : wide + 1) if (from[at] === 3) pairs.unshift([Math.floor(at / wide) - 1, (at % wide) - 1]);
  return { pairs, fit };
}

/** The texts that are drawn at a moment and are sung there: about a third of each is heard around it. All of them when none is. */
export function sungOf(parts: string[], from: number, to: number, heard: Heard[]): string[] {
  const keyed = keysFor(parts), ears = earsOf(heard.filter((h) => h.at > from - 3 && h.at < to + 3), keyed).map((h) => h.key);
  const sung = parts.filter((text) => { const its = piecesOf(text).map(keyed).filter(Boolean); return pair(its, ears).size >= Math.max(1, its.length * 0.33) || (parts.length < 4 && its.length >= 4); });      // a longer one was misheard rather
  return sung.length ? sung : parts;
}

/**
 * Puts lyrics in time with the recording they are shown with. Lines whose words were heard say how far
 * the written times are off around them; the lines between follow their neighbours, and one there is no
 * room for was left out of this version. `sung` tells where there is singing at all: a line nobody understood
 * starts there and not in a silence. Null when these are not the words of what was heard. `piece`: only "some" of the song may be sung, as in a
 * medley, but then a good part of what was heard has to be its words, one after the other.
 */
export function align(lines: Line[], heard: Heard[], length: number | null, sung: Stretch[] | null = null, piece: "some" | "these" | null = null): Line[] | null {
  const keyed = keysFor(lines.map((l) => l.text)), words = lines.flatMap((l, line) => piecesOf(l.text).map((text, n) => ({ line, n, key: keyed(text) })).filter((w) => w.key));
  const ears = earsOf(heard, keyed);
  if (!words.length || !ears.length || words.length > 5000) return null;
  if (piece === "some") {      // which of its lines these are is found first: in all of a song, any few words are found somewhere
    const { pairs: its } = part(words.map((w) => w.key), ears.map((h) => h.key));
    if (its.length < ears.length * 0.35) return null;
    return align(lines.slice(words[its[0][0]].line, words[its.at(-1)![0]].line + 1), heard, length, sung, "these");
  }
  const pairs = pair(words.map((w) => w.key), ears.map((h) => h.key));

  type Sure = { line: number; time: number; off: number; at: Map<number, number> };
  const sizes = new Map<number, number>();
  for (const w of words) sizes.set(w.line, (sizes.get(w.line) ?? 0) + 1);
  const surely = (line: number, at: Map<number, number>): Sure | null => {
    const all = sizes.get(line)!;
    if (at.size < Math.max(2, Math.ceil(all / 2))) return null;
    const found = [...at].sort((a, b) => a[0] - b[0]), [[first, from]] = found, [last, to] = found.at(-1)!;
    if (to - from > Math.max(6, all * 1.2)) return null;                 // spread over other lines: chance
    const pace = last > first ? Math.min(0.6, (to - from) / (last - first)) : 0.3, time = Math.max(0, from - Math.min(2.5, first * pace));
    return { line, time, off: time - lines[line].time, at };
  };
  const byLine = new Map<number, Map<number, number>>([...sizes.keys()].map((line) => [line, new Map()])), likely = new Map<number, Map<number, number>>([...sizes.keys()].map((line) => [line, new Map()]));
  for (const [i, j] of pairs) { byLine.get(words[i].line)!.set(words[i].n, ears[j].at); likely.get(words[i].line)!.set(words[i].n, likeness(words[i].key, ears[j].key)); }
  /** Where a line starts of which too little was heard to be sure: the most words that follow each other as they are sung. */
  const partly = (line: number, from: number, to: number): { time: number; at: Map<number, number> } | null => {
    const all = [...(byLine.get(line) ?? [])].filter(([, at]) => at > from && at < to).sort((a, b) => a[0] - b[0]);
    let best: typeof all = [], most = 0;
    all.forEach((first, i) => {
      const run = [first];
      for (const next of all.slice(i + 1)) { const [n, at] = run.at(-1)!, each = (next[1] - at) / (next[0] - n); if (each > 0.04 && each < 1.3) run.push(next); }
      const sure = run.reduce((s, [n]) => s + likely.get(line)!.get(n)!, 0);
      if (run.length > 1 && sure > most) { best = run; most = sure; }
    });
    if (most < Math.max(1.35, sizes.get(line)! * 0.22)) return null;
    const [[n, at], [last, end]] = [best[0], best.at(-1)!], time = Math.max(from, at - Math.min(2.5, n * Math.min(0.6, (end - at) / (last - n))));
    return { time, at: new Map(best) };
  };
  let sure = [...byLine].flatMap(([line, at]) => surely(line, at) ?? []);
  // one that disagrees with two neighbours who agree was a repeated word somewhere else
  sure = sure.filter((s, i) => {
    const before = sure[i - 1], after = sure[i + 1];
    return !(before && after && Math.abs(before.off - after.off) < 1 && Math.abs(s.off - before.off) > 2);
  });
  if (sure.length < Math.max(piece ? 2 : 3, byLine.size * 0.2)) return null;
  // people wrote the times down better than a listener hears them: where they only differ a little, theirs stay
  const usual = sure.map((_, i) => middle(sure.slice(Math.max(0, i - 4), i + 5).map((s) => s.off)));
  sure.forEach((s, i) => { if (Math.abs(s.off - usual[i]) <= SLIP) s.time = Math.max(0, lines[s.line].time + usual[i]); });
  const known = sure.length / byLine.size >= 0.5, jumps = sure.some((s, i) => i > 0 && Math.abs(s.off - sure[i - 1].off) > JUMP);

  const out: Line[] = [];
  let next = 0, end = -Infinity;
  lines.forEach((line, i) => {
    while (next < sure.length && sure[next].line < i) next++;
    const here = sure[next]?.line === i ? sure[next] : null, after = here ?? sure[next], before = here ? null : sure[next - 1];
    if (here) {
      if (here.time <= end) return;
      out.push({ time: here.time, text: line.text, words: spread(line.text, here.time, here.at) });
      end = here.time;
      return;
    }
    let off = (before ?? after).off;
    if (before && after) {
      const a = lines[before.line].time, b = lines[after.line].time, way = b > a ? (line.time - a) / (b - a) : 0;
      off = Math.abs(after.off - before.off) <= 1.5 ? before.off + (after.off - before.off) * way : way < 0.5 ? before.off : after.off;
    }
    const some = sizes.has(i) ? partly(i, end + 0.2, after ? after.time - 0.3 : length ?? Infinity) : null;
    if (some && (before || after)) {
      out.push({ time: some.time, text: line.text, words: spread(line.text, some.time, some.at) });
      end = some.time;
      return;
    }
    // in a version that jumps, whether it is sung there is not known where the times on both sides do not agree
    const maybe = !!sung && !!line.text && jumps && !(before && after && Math.abs(after.off - before.off) <= AGREE);
    // where the recording goes another way, only what stands right beside a line that was heard is likely sung
    const far = Math.min(before ? line.time - lines[before.line].time : Infinity, after ? lines[after.line].time - line.time : Infinity);
    if (before && after ? Math.abs(after.off - before.off) > 3 && far > BESIDE : !known && far > BESIDE * 2) return;
    const time = line.text && sung ? voiced(sung, line.time + off, end + 0.2, after ? after.time - 0.8 : Infinity) : line.time + off;
    if (time === null || time < 0 || time <= end + 0.2 || (after && time > after.time - 0.3) || (length && time > length)) return;
    out.push({ time, text: line.text, ...(maybe && { maybe }) });
    end = time;
  });
  for (let i = out.length - 1; i > 0; i--) if (!out[i].words && out[i].text && out[i - 1].words && out[i].time < out[i - 1].words!.at(-1)!.at - 0.3) out.splice(i, 1);
  // and none is hurried: one with much less room than it was written with was not sung here
  const room = new Map(lines.map((l, i) => [l.text, (lines[i + 1]?.time ?? Infinity) - l.time]));
  for (let i = out.length - 2; i >= 0; i--) {
    const has = out[i + 1].time - out[i].time;
    const size = piecesOf(out[i].text).length;
    if (!out[i].words && size && ((has < room.get(out[i].text)! * 0.6 && has < size * 0.35) || (!known && has < size * 0.35))) out.splice(i, 1);
    else if (!known && size && has < size * 0.35 && !out[i + 1].words) out.splice(i + 1, 1);
  }

  // what was heard outside of those lines may be a part that is sung again, or before its turn
  const spans = sure.map((s) => [s.time - 0.3, Math.max(...s.at.values()) + 0.3]);
  const search = (free: typeof ears): Sure[] => {
    if (free.length < 6) return [];
    const { pairs: found, fit } = part(words.map((w) => w.key), free.map((e) => e.key));
    if (fit < 5) return [];
    const here = new Map<number, Map<number, number>>();
    for (const [i, j] of found) here.set(words[i].line, (here.get(words[i].line) ?? new Map()).set(words[i].n, free[j].at));
    return [...search(free.slice(0, found[0][1])), ...[...here].flatMap(([line, at]) => surely(line, at) ?? []), ...search(free.slice(found.at(-1)![1] + 1))];
  };
  const stretches: (typeof ears)[] = [[]];
  let turn = 0;
  for (const e of ears) {
    const now = spans.filter(([from]) => from <= e.at).length;
    if (now !== turn) { stretches.push([]); turn = now; }
    if (!spans.some(([from, to]) => e.at >= from && e.at <= to)) stretches.at(-1)!.push(e);
  }
  const more = stretches.flatMap(search).map((s): Line => ({ time: s.time, text: lines[s.line].text, words: spread(lines[s.line].text, s.time, s.at) }));
  // a line that was only guessed to be there makes room for one that was heard
  const still = out.filter((l) => l.words || !more.some((m) => l.time > m.time - 1.5 && l.time < m.words!.at(-1)!.at + 0.3));
  return [...still, ...more].sort((a, b) => a.time - b.time).filter((l, i, all) => !i || l.time > all[i - 1].time);
}

/** The start of the singing a line belongs to: where it was thought to be, or the next one; null when nobody sings. */
export function voiced(sung: Stretch[], time: number, from: number, to: number): number | null {
  const near = sung.find(([a, b]) => Math.abs(a - time) < 1 && a >= from && a <= to && b - a > 0.4);
  if (near) return near[0];
  if (sung.some(([a, b]) => a <= time && time < b - 0.3)) return time;
  return sung.find(([a, b]) => a > time && a >= from && a <= to && b - a > 0.4)?.[0] ?? null;
}

/** What two listeners heard: all of the first, and the second where the first heard nothing. */
export function together<T extends Heard>(first: T[], second: T[]): T[] {
  if (!first.length || !second.length) return first.length ? first : second;
  let i = 0;
  const alone = second.filter((s) => {
    while (i < first.length - 1 && first[i + 1].at <= s.at) i++;
    return Math.abs(first[i].at - s.at) >= 1.5 && Math.abs((first[i + 1] ?? first[i]).at - s.at) >= 1.5;
  });
  return [...first, ...elsewhere(alone, first, second)].sort((a, b) => a.at - b.at);
}

const NEAR = 25, WORDS = 6;      // seconds; and how many words or signs make a sentence that is not said by chance
/** Without the sentences the first one heard a little earlier or later, where the second has none: that is the same singing, written at a wrong time (D149). */
function elsewhere<T extends Heard>(alone: T[], first: T[], second: T[]): T[] {
  const runs: T[][] = [];
  for (const w of alone) { const run = runs.at(-1); if (run && w.at - run.at(-1)!.at < 1.5) run.push(w); else runs.push([w]); }
  return runs.filter((run) => {
    const said = earsOf(run, key), from = run[0].at, to = run.at(-1)!.at, ears = earsOf(first.filter((f) => f.at > from - NEAR && f.at < to + NEAR), key);
    if (said.length < WORDS || !ears.length) return true;
    const { pairs } = part(said.map((w) => w.key), ears.map((w) => w.key));
    if (pairs.length < Math.max(WORDS, said.length * 0.6)) return true;
    const [a, b] = [ears[pairs[0][1]].at, ears[pairs.at(-1)![1]].at];
    return second.some((s) => s.at > a - 0.5 && s.at < b + 0.5);
  }).flat();
}

/** The lines without one that is there twice for the same sung words: its text was written once more than it is sung. */
export function once(lines: Line[]): Line[] {
  const kept: Line[] = [];
  for (const line of lines) {
    const twice = line.words && kept.slice(-3).some((k) => k.words && key(k.text) === key(line.text)
      && line.words!.filter((w) => k.words!.some((o) => Math.abs(o.at - w.at) < 0.02)).length >= Math.max(2, line.words!.length / 3));
    if (!twice) kept.push(line);
  }
  return kept;
}

/** Lyrics someone put in time by hand: their lines stay, and get the times of their words where those were heard. */
export function withWords(lines: Line[], heard: Heard[], length: number | null): Line[] {
  const found = align(lines, heard, length)?.filter((l) => l.words);
  if (!found) return lines;
  const near = lines.map((l) => (l.text && !l.words ? found.find((f) => f.text === l.text && Math.abs(f.time - l.time) < 1.2) : undefined));
  if (near.filter(Boolean).length < found.length / 2) return lines;
  return lines.map((l, i) => (near[i] ? { ...l, words: near[i].words!.map((w, k) => ({ ...w, at: Math.max(l.time, k ? w.at : l.time) })) } : l));
}

/** Times for lyrics that have none: from the lines that were heard, and shared out over those between. */
export function timePlain(plain: string, heard: Heard[], length: number | null, sung: Stretch[] | null = null): Line[] | null {
  const lines = roughly(plain, heard);
  return lines && align(lines, heard, length, sung);
}
export function roughly(plain: string, heard: Heard[]): Line[] | null {
  const texts = plain.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !/^\[.*\]$/.test(l));
  const keyed = keysFor(texts), words = texts.flatMap((t, line) => piecesOf(t).map((p) => ({ line, key: keyed(p) })).filter((w) => w.key));
  const ears = earsOf(heard, keyed);
  if (!words.length || !ears.length || words.length > 5000) return null;
  const sizes = texts.map(() => 0), found = texts.map((): number[] => []);
  for (const w of words) sizes[w.line]++;
  for (const [i, j] of pair(words.map((w) => w.key), ears.map((e) => e.key))) found[words[i].line].push(ears[j].at);
  const known = texts.flatMap((_, i) => (found[i].length >= Math.max(2, Math.ceil(sizes[i] / 2)) && Math.max(...found[i]) - Math.min(...found[i]) <= Math.max(6, sizes[i] * 1.2) ? [{ i, at: Math.min(...found[i]) }] : []))
    .filter((k, n, all) => !n || k.at > all[n - 1].at);
  if (known.length < Math.max(3, texts.length * 0.2)) return null;
  return texts.map((text, i): Line => {
    const b = known.findIndex((k) => k.i >= i), after = known[b], before = b < 0 ? known.at(-1) : known[b - 1];
    if (after?.i === i) return { time: after.at, text };
    if (before && after) return { time: before.at + ((after.at - before.at) * (i - before.i)) / (after.i - before.i), text };
    return { time: Math.max(0, before ? before.at + (i - before.i) * 4 : after.at - (after.i - i) * 4), text };
  });
}

/** A time for every word of a line, from the ones that were heard. */
function spread(text: string, from: number, at: Map<number, number>): TimedWord[] {
  const pieces = piecesOf(text), times: number[] = [];
  let known = [...at].filter(([, t]) => t >= from).sort((a, b) => a[0] - b[0]);
  if (known[0]?.[0] !== 0) known = [[0, from], ...known];
  const [last, to] = known.at(-1)!, pace = last ? Math.min(0.6, (to - from) / last) : 0.35;
  pieces.forEach((_, i) => {
    const b = known.findIndex(([n]) => n >= i);
    if (b < 0) times.push(to + (i - last) * pace);
    else if (known[b][0] === i) times.push(known[b][1]);
    else { const [n0, t0] = known[b - 1], [n1, t1] = known[b]; times.push(t0 + ((t1 - t0) * (i - n0)) / (n1 - n0)); }
  });
  return pieces.map((piece, i) => ({ text: piece, at: times[i] }));
}

const FASTEST = 10;                      // words in a second: more than that is noise
const ENOUGH = 8, SURE_OF = 0.42;      // words, and how sure of them on average, before what was heard is shown for a part no line covers
const AGREED = 0.75, CLEAR = 0.55, STUCK = 5, LONG = 32;        // how much of a line two listeners have to agree on, and how sure of it the first has to be: they make the same mistakes with what is hardly to be heard; how often the same few words come before nobody sings them
const LA = /^(la|na|da|oh|ah|ooh|hey|yeah|[啦啊哦呀ラらナなアあ라나])/u;      // and what is sung over and over, though not for ever
/** Whether two listeners heard the same around a time. One word over and over is not singing but a listener that got stuck, and the other gets stuck there too. */
export function agreed(one: Heard[], other: Heard[]): (line: Line) => boolean {
  const keyed = keysFor([...one, ...other].map((h) => h.text)), cut = (list: Heard[]) => list.flatMap((h) => (isHan(key(h.text)) ? [...key(h.text)] : [h.text]).map((t) => ({ at: h.at, p: h.p ?? 1, key: keyed(t) }))).filter((h) => h.key);
  const a = cut(one), b = cut(other), stuck = new Set<number>();
  for (const n of [1, 2, 3]) for (let i = n, run = 0; i <= a.length; i++) {
    if (i < a.length && a[i].key === a[i - n].key) { run++; continue; }
    if (run >= n * ((LA.test(a[i - 1].key) ? LONG / n : STUCK) - 1)) for (let k = i - run - n; k < i; k++) stuck.add(k);
    run = 0;
  }
  const right = a.map((h, i) => !stuck.has(i) && b.some((o) => Math.abs(o.at - h.at) < 1 && likeness(h.key, o.key) > 0));
  return (line) => {
    const from = line.words![0].at, to = line.words!.at(-1)!.at, its = a.flatMap((h, i) => (h.at >= from && h.at <= to ? [{ ok: right[i], p: h.p }] : []));
    return its.filter((h) => h.ok).length >= Math.max(1, its.length * AGREED) && its.reduce((sum, h) => sum + h.p, 0) >= its.length * CLEAR;
  };
}
const SAME = 0.7, SURER = 0.1, FEW = 3;        // how much of a line's letters are the same before it is the same singing; how much surer the other has to be of a word; words that are weighed at once
/** `both`: the two listeners wrote the same word there. */
type Told = Heard & By & { line?: number; both?: true };
/**
 * What two listeners heard of a line, as one (D153). They often part the same sounds into other words ("a song defying", "a signifying"): then the one who is surer says which, and the line counts
 * for both. Gives what is to be shown, and what the second one says of it.
 */
export function weighed(one: Told[], two: Heard[]): [Told[], Heard[]] {
  const lines: Told[][] = [];
  for (const h of one) { const last = lines.at(-1), was = last?.at(-1); if (was && h.line !== undefined && was.line === h.line && h.at - was.at < 2.5) last!.push(h); else lines.push([h]); }
  const out: Told[] = [], other = [...two], sure = (l: Heard[]) => l.reduce((n, h) => n + (h.p ?? 1), 0) / Math.max(1, l.length);
  for (const its of lines) {
    const from = its[0].at - 0.7, to = its.at(-1)!.at + 0.7, theirs = two.filter((h) => h.at >= from && h.at <= to), n = its.length, m = theirs.length;
    if (its.some((h) => h.by || isHan(key(h.text))) || !m) { out.push(...its); continue; }
    const best = Array.from({ length: n + 1 }, () => new Float32Array(m + 1)), like = (i: number, j: number) => (Math.abs(its[i].at - theirs[j].at) < 1 ? likeness(key(its[i].text), key(theirs[j].text)) : 0);
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) { const is = like(i, j); best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], is ? is + best[i + 1][j + 1] : 0); }
    const told: Told[] = [], pick = (a: Told[], b: Heard[]) => told.push(...(a.length && b.length && a.length <= FEW && b.length <= FEW && sure(b) > sure(a) + SURER ? b.map((h) => ({ ...h, line: its[0].line })) : a));
    let a: Told[] = [], b: Heard[] = [], met = 0;
    for (let i = 0, j = 0; i < n || j < m;) {
      const is = i < n && j < m ? like(i, j) : 0;
      if (is && best[i][j] === Math.fround(is + best[i + 1][j + 1])) {
        pick(a, b); a = []; b = []; met++;
        if (key(its[i].text) === key(theirs[j].text)) told.push({ ...its[i], p: Math.max(its[i].p ?? 1, theirs[j].p ?? 1), both: true }); else pick([its[i]], [theirs[j]]);
        i++; j++;
      } else if (j === m || (i < n && best[i][j] === best[i + 1][j])) a.push(its[i++]); else b.push(theirs[j++]);
    }
    pick(a, b);
    const letters = (l: Heard[]) => l.map((h) => key(h.text)).join("");
    if (!met || letters(its).length < 8 || spelledAlike(letters(its), letters(theirs)) < SAME) { out.push(...(met ? its.map((h) => told.find((t) => t.both && t.at === h.at) ?? h) : its)); continue; }
    out.push(...told); other.push(...told);
  }
  return [out, other.sort((a, b) => a.at - b.at)];
}

/** The lines, and between them what was heard where this version sings words of its own. A line that was only guessed to be
 *  there stays when what was heard could be it, and makes room when far more was sung. Only for a song whose singer was
 *  heard alone, which is when `sung` is known: with the music around, too much is heard that nobody sings. `again` is what a second
 *  listener heard: only what both agree on is shown. */
export function filled(lines: Line[], heard: (Heard & By & { line?: number })[], sung: Stretch[] | null, again: Heard[] = heard): Line[] {
  if (!sung) return lines;
  const both = agreed(heard.filter((h) => !h.by), again);
  const out: Line[] = [];
  const between = (from: number, to: number, least: number): Line[] => {
    const own = heard.filter((h) => !h.by && h.at > from && h.at < to && key(h.text) && sung.some(([a, b]) => h.at >= a - 0.5 && h.at <= b + 0.5))
      .filter((h, _, all) => all.filter((o) => Math.abs(o.at - h.at) < 0.5).length <= FASTEST);
    return own.length >= Math.max(ENOUGH, least) && own.reduce((s, h) => s + (h.p ?? 1), 0) / own.length >= SURE_OF ? enough(linesOf(own).filter(both)) : [];
  }, enough = (some: Line[]) => (some.reduce((n, l) => n + l.words!.length, 0) >= ENOUGH ? some : []);
  const after = (line: Line, to: number) => (line.words ? between(line.words.at(-1)!.at + 0.5, to, 0) : between(line.time - 0.3, to, line.text ? piecesOf(line.text).length * 1.5 : 0));
  // the guesses go first: what was heard is not cut in two where one of them had been
  const still = lines.map((line, i) => !!line.words || !after(line, (lines[i + 1]?.time ?? Infinity) - 0.3).length);
  const next = (i: number) => (lines.find((_, n) => n >= i && still[n])?.time ?? Infinity) - 0.3;
  lines.forEach((line, i) => {
    if (!still[i]) { if (i && still[i - 1] && !lines[i - 1].words) out.push(...between(line.time - 0.3, next(i), 0)); return; }
    if (!out.length) out.push(...between(-1, line.time - 0.3, 0));
    out.push(line);
    if (line.words) out.push(...after(line, next(i + 1)));
  });
  return out.length ? out : between(-1, Infinity, 0);
}

const WIDEST = 10;        // words in a line
/** A long line in pieces: cut where a sentence ends or the singer rests, and near its middle when there is nothing of that. Signs come without either, so of those ten are taken at a time. */
function parted<T extends Heard>(run: T[]): T[][] {
  if (run.length <= WIDEST) return [run];
  if (run.some((h) => isHan(key(h.text)))) return [run.slice(0, WIDEST), ...parted(run.slice(WIDEST))];
  let cut = 0, most = -Infinity;
  for (let i = 2; i <= run.length - 2; i++) {
    const good = (/[,.;:!?，。、！？]["”’)]?$/u.test(run[i - 1].text) ? 1 : 0) + Math.min(1.5, run[i].at - run[i - 1].at) - Math.abs(i / run.length - 0.5);
    if (good > most) { most = good; cut = i; }
  }
  return [...parted(run.slice(0, cut)), ...parted(run.slice(cut))];
}
/** What was heard, as lines of their own, for a song nobody has written down. */
export function linesOf(heard: (Heard & { line?: number })[]): Line[] {
  const runs: (Heard & { line?: number })[][] = [];
  for (const h of heard) { const run = runs.at(-1), last = run?.at(-1); if (last && h.line === last.line && h.at - last.at < 2.5) run!.push(h); else runs.push([h]); }
  const lines = runs.flatMap(parted).map((run): Line => ({ time: run[0].at, text: run.map((h) => h.text).reduce((all, t) => all + (isHan(t) ? "" : " ") + t), words: run.map(({ text, at }) => ({ text, at })) }));
  // a word or two that stood alone go with the line beside them
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i], size = (x?: Line) => x?.words!.length ?? 99, near = (a?: Line, b?: Line) => !!a && !!b && b.time - a.words!.at(-1)!.at < 1.5 && size(a) + size(b) <= 13;
    if (size(l) > 2 || (size(l) > 1 && !isHan(l.text))) continue;
    const to = near(l, lines[i + 1]) ? i : near(lines[i - 1], l) ? i - 1 : -1;
    if (to < 0) continue;
    const [a, b] = [lines[to], lines[to + 1]];
    lines.splice(to, 2, { time: a.time, text: a.text + (isHan(b.words![0].text) ? "" : " ") + b.text, words: [...a.words!, ...b.words!] });
    i = to - 1;
  }
  for (const l of lines) l.words!.forEach((w, i) => { if (i < l.words!.length - 1 && !isHan(w.text)) w.text += " "; });
  return lines;
}

/** How much of a text was heard, in its order: from 0 to 1. */
export function heardAs(text: string, heard: Heard[]): number {
  const keyed = keysFor([text]), its = piecesOf(text).map(keyed).filter(Boolean);
  return its.length ? pair(its, earsOf(heard, keyed).map((h) => h.key)).size / its.length : 0;
}

export { toLrc };

const FAR = [-40, -33, -27, -21, -16, 16, 21, 27, 33, 40];
/**
 * Lyrics as a whole beside what was heard, for a singer so hard to understand that no line is sure by itself (D141): when they were written for this
 * recording, much more of all lines is heard at one shift than far from it. Gives them at that shift, or null when it is not so.
 */
export function asOne(lines: Line[], heard: Heard[]): Line[] | null {
  const its = lines.filter((l) => l.text && piecesOf(l.text).length > 1);
  if (its.length < 12 || heard.length < 30) return null;
  const keyed = keysFor(its.map((l) => l.text)), keys = its.map((l) => piecesOf(l.text).map(keyed).filter(Boolean)), ears = earsOf(heard, keyed);
  const fits = (by: number) => its.reduce((n, l, i) => {
    const near = ears.filter((h) => h.at > l.time + by - 0.6 && h.at < Math.min(its[i + 1]?.time ?? Infinity, l.time + 6) + by + 0.6);
    return n + (near.length && keys[i].length ? pair(keys[i], near.map((h) => h.key)).size / keys[i].length : 0);
  }, 0) / its.length;
  const tried = Array.from({ length: 41 }, (_, i) => -5 + i * 0.25).map((by) => ({ by, n: fits(by) })), best = Math.max(...tried.map((t) => t.n));
  // a line is as long as its words need and more, so several shifts are as good: the last one before the first words fall out of it tells where it starts
  const shift = tried.findLast((t) => t.n >= best * 0.9)!.by - 0.6;
  const chance = FAR.reduce((n, by) => n + fits(by), 0) / FAR.length;
  if (best < 0.18 || best < chance * 2.2) return null;
  return Math.abs(shift) <= 0.75 ? lines : lines.map((l) => ({ ...l, time: Math.max(0, l.time + shift), ...(l.words && { words: l.words.map((w) => ({ ...w, at: Math.max(0, w.at + shift) })) }) }));
}
