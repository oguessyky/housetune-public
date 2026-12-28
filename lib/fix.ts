import { sayTime } from "./edit-lines.ts";
import { parseLyrics, type Line } from "./lrc.ts";

// What invited people say about a song's lyrics (D145): others they suggest, or that something is wrong, and at which part. Nothing of it is seen by anybody before the admin says yes.

/** What can be wrong, as it is asked. */
export const WHAT = { words: "The words are wrong", missing: "Words are missing", time: "They come too early or too late", song: "These are of another song", other: "Something else" } as const;
export type What = keyof typeof WHAT;
export const MOST_SAID = 300;
const LONGEST = 86_400;      // seconds

export type Report = { what: What; /** Seconds into the song; null: all of it. */ at: number | null; said: string };
export function reportIn(body: unknown): Report | null {
  const { what, at = null, said = "" } = (body && typeof body === "object" ? body : {}) as { what?: unknown; at?: unknown; said?: unknown };
  if (typeof what !== "string" || !Object.hasOwn(WHAT, what) || typeof said !== "string" || (at !== null && !(typeof at === "number" && at >= 0 && at <= LONGEST))) return null;
  const words = said.replace(/[\s\p{Cc}]+/gu, " ").trim().slice(0, MOST_SAID);
  return what === "other" && !words ? null : { what: what as What, at: at === null ? null : Math.round((at as number) * 100) / 100, said: words };
}

/** A part of a song that the admin wants listened to again (D171), in seconds; `to` null: up to its end. */
export type Part = { from: number; to: number | null };
export function partIn(body: unknown): Part | null {
  const { from, to } = (body && typeof body === "object" ? body : {}) as { from?: unknown; to?: unknown }, time = (t: unknown): t is number => typeof t === "number" && t >= 0 && t <= LONGEST, cut = (t: number) => Math.round(t * 100) / 100;
  return time(from) && (to === null || (time(to) && to > from)) ? { from: cut(from), to: to === null ? null : cut(to) } : null;
}
/** From one line to another, with the second before it, where the first word may be; no other line is in it. */
export function partFrom(lines: { time: number }[], one: number, other: number): Part {
  const [a, b] = one < other ? [one, other] : [other, one], cut = (t: number) => Math.round(t * 100) / 100, next = lines[b + 1];
  return { from: cut(Math.max(0, lines[a].time - 1, a ? lines[a - 1].time + 0.05 : 0)), to: next ? cut(next.time - 0.05) : null };
}
const minutes = (at: number) => sayTime(at).replace(/\.\d+$/, "");
export const sayPart = ({ from, to }: Part) => `${minutes(from)} to ${to === null ? "the end" : minutes(to)}`;

export const linesIn = (raw: string | null): Line[] => { const { timed, plain } = parseLyrics(raw ?? ""); return (timed ?? plain.split("\n").map((text): Line => ({ time: -1, text: text.trim() }))).filter((l) => l.text); };
/** The line that is sung at a time. */
export function partOf(raw: string | null, at: number | null): string | null {
  return at === null ? null : parseLyrics(raw ?? "").timed?.findLast((l) => l.text && l.time <= at + 0.3)?.text ?? null;
}

/** `was` null: the line is new. `now` null: it was taken out. `by`: the same words, so much later. `at` null: it has no time. */
export type Change = { at: number | null; was: string | null; now: string | null; by?: number };
const DENSE = "[\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Hangul}ー]", PIECE = new RegExp(`${DENSE}|(?:(?!${DENSE})[\\p{L}\\p{M}\\p{N}'’])+`, "gu");
export type Piece = { /** To compare it by. */ is: string; /** Where it begins in the text. */ from: number };
/** What a line is compared by: its words, and single signs where a language has no spaces. */
export const piecesOf = (text: string): Piece[] => [...text.matchAll(PIECE)].map((m) => ({ is: m[0].normalize("NFKC").toLowerCase(), from: m.index }));
/** The pairs that two rows have in common, in order, as many as there can be. */
export function pairsIn<A, B>(a: A[], b: B[], same: (a: A, b: B) => boolean): [number, number][] {
  const long = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1)), out: [number, number][] = [];
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) long[i][j] = Math.max(long[i + 1][j], long[i][j + 1], same(a[i], b[j]) ? long[i + 1][j + 1] + 1 : 0);
  for (let i = 0, j = 0; i < a.length && j < b.length;) if (same(a[i], b[j]) && long[i][j] === long[i + 1][j + 1] + 1) out.push([i++, j++]); else if (long[i + 1][j] >= long[i][j + 1]) i++; else j++;
  return out;
}
const likeness = (a: string, b: string) => { const [x, y] = [piecesOf(a), piecesOf(b)]; return x.length && y.length ? pairsIn(x, y, (p, q) => p.is === q.is).length / Math.min(x.length, y.length) : 0; };

const HEARD = 0.1;           // seconds that a line has to move before it did
const CLOSE = 1.5, NEAR = 15, ALIKE = 0.5;      // seconds that two lines are apart at most to be the same one with quite other words, and with much the same ones
export type Beside = Change & { /** Nothing about it is different. */ same: boolean };
/** Two versions of the lyrics beside each other, line by line. */
export function besideIn(before: string | null, after: string): Beside[] {
  const old = linesIn(before), now = linesIn(after), when = (l: Line) => (l.time < 0 ? null : l.time), all: Beside[] = [];
  /** Between two lines that stayed: each beside the one it is like, or else the one that starts where it did. */
  const between = (gone: Line[], come: Line[]) => {
    const worth = gone.map((a) => come.map((b) => { const none = a.time < 0 || b.time < 0, apart = Math.abs(a.time - b.time), like = none || apart < NEAR ? likeness(a.text, b.text) : 0; return like >= ALIKE ? 1 + like : none || apart < CLOSE ? 0.3 : 0; }));
    const best = Array.from({ length: gone.length + 1 }, () => new Float64Array(come.length + 1));
    for (let i = gone.length - 1; i >= 0; i--) for (let j = come.length - 1; j >= 0; j--) best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], worth[i][j] ? worth[i][j] + best[i + 1][j + 1] : 0);
    for (let i = 0, j = 0; i < gone.length || j < come.length;) {
      const [a, b] = [gone[i], come[j]], alone = !a || !b;
      if (!alone && worth[i][j] && best[i][j] === worth[i][j] + best[i + 1][j + 1]) { all.push({ at: when(b), was: a.text, now: b.text, same: false }); i++; j++; continue; }
      const [skipA, skipB] = alone ? [!!a, !!b] : [best[i + 1][j] === best[i][j], best[i][j + 1] === best[i][j]];
      if (skipA && (!skipB || a.time <= b.time)) { all.push({ at: when(a), was: a.text, now: null, same: false }); i++; } else { all.push({ at: when(b), was: null, now: b.text, same: false }); j++; }
    }
  };
  let i = 0, j = 0;
  for (const [x, y] of pairsIn(old, now, (a, b) => a.text === b.text)) {
    between(old.slice(i, x), now.slice(j, y));
    const by = Math.round((now[y].time - old[x].time) * 100) / 100, moved = old[x].time >= 0 && now[y].time >= 0 && Math.abs(by) >= HEARD;
    all.push({ at: when(now[y]), was: old[x].text, now: now[y].text, ...(moved && { by }), same: !moved });
    i = x + 1; j = y + 1;
  }
  between(old.slice(i), now.slice(j));
  return all;
}
const BEFORE = 2, SOON = 3, LONG = 15;      // lines shown and played before one that changed, and the seconds that are heard before it at least and at most
/** The lines that change, each with those before it, for a line alone does not tell whether it is right. What does not follow on is a part of its own. */
export function withBefore(rows: Beside[]): Beside[][] {
  const parts: Beside[][] = [];
  let last = -2;
  rows.forEach((r, i) => { if (rows.slice(i, i + BEFORE + 1).every((x) => x.same)) return; if (last === i - 1) parts.at(-1)!.push(r); else parts.push([r]); last = i; });
  return parts;
}
/** Where the song starts when a line is pressed: one that changes is heard with those before it. */
export function startOf(rows: Beside[], row: Beside): number | null {
  const at = row.at;
  if (at === null || row.same) return at;
  const before = rows.slice(0, rows.indexOf(row)).flatMap((r) => (r.at !== null && r.at <= at && r.at >= at - LONG ? [r.at] : [])).slice(-BEFORE);
  return Math.max(0, Math.min(at - SOON, ...before));
}
/** What is different between two versions of the lyrics, line by line. */
export const changedIn = (before: string | null, after: string): Change[] => besideIn(before, after).filter((r) => !r.same).map(({ same: _, ...c }) => c);
/** A line that changed, cut where it did: on each side its parts, and whether the other one has them too. */
export function marked(was: string, now: string): [[text: string, other: boolean][], [text: string, other: boolean][]] {
  const [a, b] = [piecesOf(was), piecesOf(now)], pairs = pairsIn(a, b, (x, y) => x.is === y.is);
  const cut = (text: string, pieces: Piece[], stays: Set<number>) => {
    const out: [string, boolean][] = [];
    pieces.forEach((p, i) => { const part = text.slice(i ? p.from : 0, pieces[i + 1]?.from), other = !stays.has(i), last = out.at(-1); if (last && last[1] === other) last[0] += part; else out.push([part, other]); });
    return out.length ? out : [[text, was !== now]] as [string, boolean][];
  };
  return [cut(was, a, new Set(pairs.map(([i]) => i))), cut(now, b, new Set(pairs.map(([, j]) => j)))];
}
/** The same in a few words. */
export function countOf(changes: Change[]): string {
  const n = { changed: 0, moved: 0, added: 0, "taken out": 0 };
  for (const c of changes) n[c.was === null ? "added" : c.now === null ? "taken out" : c.by === undefined ? "changed" : "moved"]++;
  return Object.entries(n).filter(([, k]) => k).map(([is, k], i) => `${k} ${i ? "" : k === 1 ? "line " : "lines "}${is}`).join(", ");
}
