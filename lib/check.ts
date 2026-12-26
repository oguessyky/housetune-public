import { heardAs, linesOf, type Heard, type Stretch } from "./align.ts";
import type { Line } from "./lrc.ts";
import { piecesOf } from "./singing.ts";

// Whether lyrics are right, for someone who cannot read them (D143): each line beside what the listening AI heard where it stands.

/** `sure`: it sounds like what was heard there; false: it sounds otherwise, and `heard` is what it was; null: nobody can say. */
export type CheckedLine = { sure: boolean | null; heard?: string };
/** Where someone sings and no line stands, with what one listener thought it was: "" when nothing was understood. */
export type Hole = { from: number; to: number; text: string };
export type Checked = { lines: CheckedLine[]; holes: Hole[] };

const LIKE = 0.45, OTHER = 0.4;        // how much of a line has to be heard; and how much there has to be, of its length, to say that it is another one
const SURE = 0.6;                       // how sure one listening has to be of other words, when no second one heard the same
const PARTLY = 0.25;                   // so much of it was heard by one: then it may well be right. On 25 songs 7% of their lines are marked with this, and 76% when they stand at wrong places
const SUNG = 3;                        // seconds of singing without a line, before it is one that lacks
const spoken = (words: Heard[]) => linesOf(words).map((l) => l.text.trim()).join(" ");

/** `again`: what was heard the second time, with the music around the singer; null when nobody listened again. */
export function checked(lines: Line[], heard: Heard[], sung: Stretch[] | null, again: Heard[] | null = null): Checked {
  const clear = heard.filter((h) => (h.p ?? 1) >= 0.3), ends = (i: number) => lines[i + 1]?.time ?? Infinity;
  const told = lines.map((line, i): CheckedLine => {
    if (!line.text) return { sure: null };
    const last = line.words?.at(-1)?.at ?? line.time + piecesOf(line.text).length * 0.5, near = clear.filter((h) => h.at > line.time - 1.2 && h.at < Math.min(ends(i) + 0.8, last + 4)), size = piecesOf(line.text).length;
    if (!near.length) return { sure: null };
    const twice = again?.filter((h) => h.at > line.time - 1.2 && h.at < Math.min(ends(i) + 0.8, last + 4));
    if (heardAs(line.text, near) >= LIKE || (twice && heardAs(line.text, twice) >= LIKE)) return { sure: true };
    const own = near.filter((h) => h.at > line.time - 0.4 && h.at < ends(i) - 0.2), said = spoken(own.length ? own : near);
    // in singing the AI guesses a lot: it only tells against what is written when it heard the same twice, or was sure of it
    const holds = twice ? heardAs(said, twice) >= LIKE : near.reduce((n, h) => n + (h.p ?? 1), 0) / near.length >= SURE && heardAs(line.text, near) < PARTLY;
    return holds && piecesOf(said).length >= Math.max(1, size * OTHER) ? { sure: false, heard: said } : { sure: null };
  });
  if (!sung) return { lines: told, holes: [] };
  const spans = lines.filter((l) => l.text).map((l): Stretch => [l.time - 1, (l.words?.at(-1)?.at ?? l.time + piecesOf(l.text).length * 0.35) + 1.5]);
  const holes = sung.flatMap(([from, to]): Hole[] => {
    let parts: Stretch[] = [[from, to]];
    for (const [a, b] of spans) parts = parts.flatMap(([x, y]): Stretch[] => (b <= x || a >= y ? [[x, y]] : [...(a > x ? [[x, a] as Stretch] : []), ...(b < y ? [[b, y] as Stretch] : [])]));
    return parts.filter(([a, b]) => b - a >= SUNG).flatMap(([a, b]) => {
      const within = (words: Heard[], from: number, to: number) => words.filter((h) => h.at >= from - 0.3 && h.at < to), its = linesOf(within(clear, a, b));
      if (!its.length) return [{ from: a, to: b, text: "" }];
      // what only one listening thought it heard, and was not sure of, would be written into the lyrics as if it were known (D147)
      const known = (text: string, from: number, to: number) => { const words = within(clear, from, to - 0.3); return again ? heardAs(text, within(again, from - 0.5, to + 0.5)) >= LIKE : words.reduce((n, h) => n + (h.p ?? 1), 0) / words.length >= SURE; };
      const all = its.map((l, i): Hole => ({ from: l.time, to: its[i + 1]?.time ?? b, text: l.text.trim() })).filter((l) => new Set(piecesOf(l.text)).size > 1);
      return all.map((l) => (known(l.text, l.from, l.to) ? l : { ...l, text: "" })).reduce<Hole[]>((out, l) => { const last = out.at(-1); if (last && !last.text && !l.text) last.to = l.to; else out.push({ ...l }); return out; }, []);
    });
  });
  return { lines: told, holes: holes.sort((a, b) => a.from - b.from) };
}
