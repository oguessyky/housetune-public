import type { TimedWord } from "./lrc.ts";

export type Part = { text: string; from: number; to: number };

const NO_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const SLOWEST = 0.42;      // seconds a syllable, for a line that has a long break after it
const HELD = 1.4;          // the longest a word is taken to be sung, when nothing says how long it is

/** A line's words, or its letters where words have no spaces between, with the spaces after them. */
export const piecesOf = (text: string): string[] =>
  (NO_SPACES.test(text) ? [...text.matchAll(/[\x21-\x7e\u00c0-\u024f]+\s*|\S\s*/gu)].map((m) => m[0]) : text.match(/\S+\s*/g) ?? []);

/** When each piece of a line is sung: as it is known, or the line's time shared out over it. */
export function singing(text: string, from: number, next: number, words?: TimedWord[]): Part[] {
  if (words?.length) return words.map((w, i) => ({ text: w.text, from: w.at, to: Math.max(w.at + 0.05, Math.min(words[i + 1]?.at ?? next, w.at + HELD)) }));
  const pieces = piecesOf(text);
  if (!pieces.length) return [];
  const sizes = pieces.map((p) => (NO_SPACES.test(p) ? 1 : Math.max(1, Math.round(p.trim().length / 3))));
  const all = sizes.reduce((s, v) => s + v, 0), each = Math.min(SLOWEST, Math.max(0.05, ((next - from) * 0.92) / all));
  let at = from;
  return pieces.map((piece, i) => { const part = { text: piece, from: at, to: at + sizes[i] * each }; at = part.to; return part; });
}
