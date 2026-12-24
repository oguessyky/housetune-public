import type { Line } from "./lrc.ts";
import { piecesOf } from "./singing.ts";
import { voiced, type Stretch } from "./align.ts";

// Below a video there are often its lyrics, between links and thanks. Whether they are what is sung is told by lib/lyrics.ts.

const LEAST = 8;           // lines, before it is more than a few sentences
const isLine = (line: string) => /\p{L}/u.test(line) && piecesOf(line).length <= 40 && line.length <= 100 && !/https?:|www\.|[@#▶►]|^[【\[].*[】\]]$|^[^:：]{1,24}[:：]/u.test(line);

/** The parts of a video's description that are written like lyrics, each without its empty lines. */
export function lyricsIn(description: string): string[] {
  const parts: string[][] = [[]];
  for (const line of description.split(/\r?\n/).map((l) => l.trim())) if (isLine(line)) parts.at(-1)!.push(line); else if (line) parts.push([]);
  const all = parts.filter((p) => p.length >= LEAST);
  return [...(all.length > 1 ? [all.flat()] : []), ...all].map((p) => p.join("\n"));      // a medley has one for each song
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
