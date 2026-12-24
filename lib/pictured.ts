import type { Subtitle } from "./caption.ts";
import { inSimple, isSimple } from "./simple.ts";

// Words that are drawn into a video's picture (D78). The AI says what is written where, twice a second; here that becomes
// the lines somebody put there: without marks and signs, each once, as it was read best.

export type Box = [x: number, y: number, wide: number, high: number, text: string, sure: number];
export type Seen = { every: number; seen: [at: number, boxes: Box[]][] };

export function seenIn(answer: unknown): Seen {
  const { every, seen } = (answer ?? {}) as { every?: unknown; seen?: unknown };
  if (typeof every !== "number" || !(every > 0) || !Array.isArray(seen)) throw new Error("the answer has no pictures");
  return { every, seen: seen.slice(0, 20_000).map((s): Seen["seen"][number] => {
    const [at, boxes] = s as [unknown, unknown];
    if (!Number.isFinite(at) || !Array.isArray(boxes)) throw new Error("a picture is not one");
    return [at as number, boxes.slice(0, 40).map((b): Box => {
      const [x, y, w, h, text, sure] = b as unknown[];
      if (![x, y, w, h, sure].every(Number.isFinite) || typeof text !== "string") throw new Error("a text is not one");
      return [x, y, w, h, text.slice(0, 200), sure] as Box;
    })];
  }) };
}

const LETTERS: Record<string, RegExp> = { ja: /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]/gu, zh: /\p{Script=Han}/gu, ko: /\p{Script=Hangul}/gu };
const fold = (text: string) => text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
/** Signs that are read now the traditional and now the simple way are the same ones. */
const pieces = (text: string, dense: boolean) => (dense ? [...inSimple(fold(text))] : text.normalize("NFKC").toLowerCase().split(/[^\p{L}\p{N}']+/u).filter(Boolean));

/** How much two texts have in common, in order: of the shorter one, so the start of a line is like all of it. */
function common(a: string[], b: string[]): number {
  let row = new Array<number>(b.length + 1).fill(0);
  for (const x of a) { const next = [0]; b.forEach((y, j) => next.push(x === y ? row[j] + 1 : Math.max(row[j + 1], next[j]))); row = next; }
  return row[b.length] / Math.max(1, Math.min(a.length, b.length));
}

const SURE = 0.6, ALIKE = 0.6, APART = 1, TOGETHER = 0.75, STANDS = 15, SHARE = 0.3;
type Track = { from: number; to: number; x: number; y: number; wide: number; high: number; is: string[]; read: Map<string, number> };

/** `parts` are the texts it was put together from, when there is more than one: some may be signs that nobody sings. */
export type Drawn = Subtitle & { parts?: string[] };

/** The lines that are written in a video's picture in the language that is sung. */
export function writtenIn({ every, seen }: Seen, language: string): Drawn[] {
  const letters = LETTERS[language === "yue" ? "zh" : language] ?? /\p{Script=Latin}/gu, dense = language in LETTERS || language === "yue";
  const ours = (text: string) => { const all = text.match(/\p{L}/gu)?.length ?? 0, its = text.match(letters)?.length ?? 0; return its >= (dense ? 1 : 3) && its >= all * 0.6; };
  const often = new Map<string, number>();
  for (const [, boxes] of seen) for (const text of new Set(boxes.map((b) => fold(b[4])))) often.set(text, (often.get(text) ?? 0) + 1);

  const open: Track[] = [], done: Track[] = [];
  for (const [at, boxes] of seen) {
    const taken = new Set<Track>();
    for (const [x, y, wide, high, text, sure] of boxes) {
      if (sure < SURE || !ours(text) || (often.get(fold(text))! > seen.length * SHARE && often.get(fold(text))! * every > STANDS)) continue;
      const is = pieces(text, dense);
      if (!is.length) continue;
      // the same text in the picture before: near there, or anywhere when it moves
      const [near] = open.filter((t) => !taken.has(t)).map((t) => ({ t, like: common(t.is, is), far: Math.hypot(t.x - x, t.y - y) })).filter((o) => o.like >= ALIKE).sort((a, b) => b.like - a.like || a.far - b.far);
      let track = near?.t;
      if (!track) { track = { from: at, to: at, x, y, wide, high, is, read: new Map() }; open.push(track); }
      taken.add(track);
      track.to = at + every;
      track.read.set(text, (track.read.get(text) ?? 0) + sure);
      if (is.length > track.is.length) Object.assign(track, { is, x, y, wide, high });
    }
    for (let i = open.length - 1; i >= 0; i--) if (at - open[i].to >= APART) done.push(...open.splice(i, 1));
  }
  /** As it was read best: of the longest readings the one that was read most often and most surely. */
  const best = ({ read }: Track) => {
    const all = [...read].map(([text, n]) => ({ text, n, long: pieces(text, dense).length })), weigh = all.reduce((s, r) => s + r.n, 0);
    // a line that comes bit by bit is short for a while; one odd long reading is not the line
    const long = Math.max(...all.filter((r) => all.filter((o) => o.long >= r.long).reduce((s, o) => s + o.n, 0) >= Math.min(1.4, weigh * 0.5)).map((r) => r.long));
    return all.filter((r) => r.long === long).sort((a, b) => b.n - a.n)[0].text.trim();
  };
  const shown = [...done, ...open].filter((t) => t.to - t.from < STANDS * 1.4 && (t.to - t.from > every || [...t.read.values()][0] >= 0.85)).sort((a, b) => a.from - b.from || a.y - b.y);
  // a piece of a line, drawn once more beside it or a moment before, is not sung once more
  const its = shown.map((t) => pieces(best(t), dense)), piece = (a: string[], b: string[]) => common(a, b) >= (dense ? 0.8 : 1);
  const tracks = shown.filter((t, i) => !shown.some((o, k) => k !== i && o.from < t.to + APART && o.to > t.from - APART && (its[k].length > its[i].length || (its[k].length === its[i].length && k < i && o.from < t.to && o.to > t.from)) && piece(its[i], its[k])));

  const lines: { from: number; to: number; its: Track[] }[] = [];
  for (const t of tracks) {
    const line = lines.at(-1);
    if (line && t.from - line.from <= TOGETHER && t.from < line.to) { line.its.push(t); line.to = Math.max(line.to, t.to); } else lines.push({ from: t.from, to: t.to, its: [t] });
  }
  const all = lines.map(({ from, to, its }): Drawn => {
    const rows: Track[][] = [];
    for (const t of [...its].sort((a, b) => a.y + a.high / 2 - b.y - b.high / 2)) {
      const row = rows.at(-1), last = row?.at(-1);
      if (last && Math.abs(last.y + last.high / 2 - t.y - t.high / 2) < Math.max(last.high, t.high) * 0.7) row!.push(t); else rows.push([t]);
    }
    // a line with a space in it is found as two texts: they come and go together, and stand hardly farther apart than its signs do
    const one = (a: Track, b: Track) => Math.abs(a.from - b.from) <= every && Math.abs(a.to - b.to) <= every && Math.abs(a.high - b.high) < Math.max(a.high, b.high) * 0.35 && b.x - a.x - a.wide < (a.wide / a.is.length) * (dense ? 1.5 : 0.5);
    const parts = rows.flatMap((r) => r.sort((a, b) => a.x - b.x).reduce<{ last: Track; text: string }[]>((all, t) => { const before = all.at(-1); if (before && one(before.last, t)) { before.last = t; before.text += ` ${best(t)}`; } else all.push({ last: t, text: best(t) }); return all; }, []).map((p) => p.text)).map((text) => text.replace(/^[\s\-–—_~·•|]+|[\s\-–—_~·•|]+$/g, "")).filter(Boolean);
    return { from, to, text: parts.join(" "), ...(parts.length > 1 && { parts }) };
  });
  const plain = (language === "zh" || language === "yue") && isSimple(all.map((l) => l.text).join(""));      // written like most of it is
  return plain ? all.map((l) => ({ ...l, text: inSimple(l.text), ...(l.parts && { parts: l.parts.map(inSimple) }) })) : all;
}
