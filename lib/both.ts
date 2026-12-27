import type { Heard } from "./align.ts";
import { pairsIn, piecesOf } from "./fix.ts";
import type { Line } from "./lrc.ts";
import { inSimple } from "./simple.ts";

const MANY = 4, MOST = 0.8, ALSO = 1, WORTH = 0.7;       // words a line has to have, how many of them both have to have heard, how many seconds the two may be apart, and how far a line has to be off
/** Lines that could not be placed, put where both listeners heard them, when that is between the lines beside them. */
export function whereBoth(lines: Line[], heard: (Heard & { by?: string })[], again: Heard[] | null): Line[] {
  if (!again?.length) return lines;
  const [one, other] = [heard.filter((h) => !h.by), again].map((list) => list.flatMap((h) => piecesOf(h.text).map((p) => ({ is: inSimple(p.is), at: h.at })))), out = [...lines];
  const begins = (text: string, list: typeof one, from: number, to: number): number | null => {
    const its = piecesOf(text).map((p) => inSimple(p.is)), near = list.filter((h) => h.at > from && h.at < to), pairs = pairsIn(its, near, (a, b) => a === b.is);
    if (its.length < MANY || pairs.length < its.length * MOST || pairs[0][0] !== 0 || pairs[1][0] !== 1) return null;
    return near[pairs.at(-1)![1]].at - near[pairs[0][1]].at < its.length ? near[pairs[0][1]].at : null;      // in one go, and not a word here and another there
  };
  for (let i = out.length - 1; i >= 0; i--) {
    const line = out[i], before = lines[i - 1];
    if (line.words || !line.text) continue;
    const from = before ? before.words?.at(-1)!.at ?? before.time + 0.3 : -1, to = (out[i + 1]?.time ?? Infinity) - 0.3, at = begins(line.text, one, from, to), too = at === null ? null : begins(line.text, other, from, to);
    if (at !== null && too !== null && Math.abs(at - too) < ALSO && Math.abs(at - line.time) > WORTH) out[i] = { ...line, time: at };
  }
  return out;
}

const SOON = 3, BEGINS = 0.8, LETTERS = 3;       // seconds before the whole line, how many of a piece's letters are the ones it begins with, and how many a piece has at least
/** The lines of a video that writes them letter by letter, without the pieces that were read before a line was whole. One that was heard is no piece. */
export function wholeOnes(lines: Line[]): Line[] {
  const letters = (text: string) => [...inSimple(text.normalize("NFKC").toLowerCase()).replace(/[^\p{L}\p{N}]/gu, "")], all = lines.map((l) => letters(l.text));
  return lines.filter((l, i) => l.words || !l.text || all[i].length < LETTERS || !lines.some((o, k) => k > i && k <= i + 3 && o.time - l.time <= SOON && all[k].length > all[i].length
    && pairsIn(all[i], all[k].slice(0, all[i].length + 1), (a, b) => a === b).length >= all[i].length * BEGINS));
}
