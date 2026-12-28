import type { Line, Lyrics, TimedWord } from "./lrc.ts";
import { toLrc } from "./lrc.ts";

// The lines on the page where lyrics are written and put in time (D143). Each change gives new rows, so the ones before are there to go back to.

export type Row = { id: number; /** Null: nobody said yet when it is sung. */ time: number | null; text: string; words?: TimedWord[] };
/** How far a move goes: this line, or all from it on, or all of them. */
export type Reach = "one" | "on" | "all";

const APART = 0.05;        // seconds, the least between two lines
const EACH = 4;            // a line that nobody timed yet is taken to be this long
const round = (s: number) => Math.round(s * 100) / 100;
const by = (row: Row, much: number): Row => (row.time === null ? row : { ...row, time: round(row.time + much), ...(row.words && { words: row.words.map((w) => ({ ...w, at: round(w.at + much) })) }) });

/** The lyrics as they are shown: `shift` is what the whole song was moved by. */
export function rowsOf({ timed, plain }: Lyrics, shift: number): Row[] {
  if (!timed) return plain.split("\n").map((t) => t.trim()).filter(Boolean).map((text, id) => ({ id, time: null, text }));
  return timed.map(({ time, text, words }, id) => { const row = by({ id, time, text, ...(words && { words }) }, shift); return { ...row, time: Math.max(0, row.time!) }; });
}

export const setText = (rows: Row[], id: number, text: string): Row[] => rows.map((r) => (r.id === id && r.text !== text ? { id, time: r.time, text } : r));

const before = (rows: Row[], i: number) => rows.slice(0, i).findLast((r) => r.time !== null)?.time ?? null;
const after = (rows: Row[], i: number) => rows.slice(i + 1).find((r) => r.time !== null)?.time ?? null;

/** Moves lines, never past the ones that stay and never before the song begins. */
export function move(rows: Row[], id: number, much: number, reach: Reach): Row[] {
  const i = rows.findIndex((r) => r.id === id), at = reach === "all" ? rows.find((r) => r.time !== null)?.time : rows[i]?.time;
  if (at === undefined || at === null) return rows;
  const least = reach === "all" ? 0 : (before(rows, i) ?? -APART) + APART, most = reach === "one" ? (after(rows, i) ?? Infinity) - APART : Infinity;
  const way = round(Math.max(least, Math.min(most, at + much)) - at);
  return way ? rows.map((r, n) => (reach === "all" || n === i || (reach === "on" && n > i) ? by(r, way) : r)) : rows;
}

/** This line starts at `at`. The ones after it keep their distance to it, and any before it that would come later step back. */
export function tap(rows: Row[], id: number, at: number): Row[] {
  const i = rows.findIndex((r) => r.id === id), was = rows[i]?.time;
  if (i < 0) return rows;
  const now = Math.max(0, round(at)), made = rows.map((r, n) => (n < i ? r : n > i ? (was === null ? r : by(r, now - was!)) : was === null ? { ...r, time: now } : by(r, now - was!)));
  let next = now;
  for (let n = i - 1; n >= 0; n--) { const t = made[n].time; if (t === null) continue; if (t <= next - APART) break; next = Math.max(0, round(next - APART)); made[n] = by(made[n], next - t); }
  next = now;
  for (let n = i + 1; n < made.length; n++) { const t = made[n].time; if (t === null) continue; if (t >= next + APART) break; next = round(next + APART); made[n] = by(made[n], next - t); }
  return made;
}

/** A line under another one, or before all of them. Its time is known, or it is between its neighbours'. */
export function addAfter(rows: Row[], under: number | null, text: string, time: number | null): [Row[], id: number] {
  const i = under === null ? -1 : rows.findIndex((r) => r.id === under), id = rows.reduce((n, r) => Math.max(n, r.id), -1) + 1;
  const last = i < 0 ? null : rows[i].time ?? before(rows, i), next = after(rows, i), timed = rows.some((r) => r.time !== null);
  const at = time ?? (!timed ? null : last === null ? Math.max(0, (next ?? 1) - 1) : next === null ? last + EACH : last + (next - last) / 2);
  return [[...rows.slice(0, i + 1), { id, time: at === null ? null : round(at), text }, ...rows.slice(i + 1)], id];
}
export const without = (rows: Row[], id: number): Row[] => rows.filter((r) => r.id !== id);

/** The line that was worked on, in the lyrics as they were loaded again: the same words nearest to its time, or else what stands there now. `place`: where it was in the list. */
export function stillThere(rows: Row[], was: Row, place: number): Row | null {
  const far = (r: Row, i: number) => (r.time === null || was.time === null ? Math.abs(i - place) : Math.abs(r.time - was.time)), near = (some: Row[]) => some.reduce<Row | null>((best, r) => (!best || far(r, rows.indexOf(r)) < far(best, rows.indexOf(best)) ? r : best), null);
  return near(rows.filter((r) => r.text === was.text)) ?? near(rows);
}

/** As it is kept: a lyrics file, or plain words while no line has a time. Lines that have none yet stand between the others. */
export function textOf(rows: Row[]): string {
  if (!rows.some((r) => r.time !== null)) return rows.map((r) => r.text.trim()).filter(Boolean).join("\n");
  const lines: Line[] = [];
  for (let i = 0; i < rows.length; i++) {
    const { time, text, words } = rows[i];
    if (time !== null) { lines.push({ time, text: text.trim(), ...(words && { words }) }); continue; }
    const to = rows.findIndex((r, n) => n > i && r.time !== null), until = to < 0 ? null : rows[to].time!, from = lines.at(-1)?.time ?? null, many = (to < 0 ? rows.length : to) - i;
    const step = until === null ? EACH : from === null ? Math.min(EACH, until / (many + 1)) : (until - from) / (many + 1), start = from ?? until! - step * (many + 1);
    for (let n = 0; n < many; n++) lines.push({ time: round(start + step * (n + 1)), text: rows[i + n].text.trim() });
    i += many - 1;
  }
  return toLrc(lines.sort((a, b) => a.time - b.time));
}

/** A time as it is read, with its hundredths. */
export function sayTime(time: number | null): string {
  if (time === null) return "–:––";
  const all = Math.round(time * 100);
  return `${Math.floor(all / 6000)}:${((all % 6000) / 100).toFixed(2).padStart(5, "0")}`;
}
/** What was typed as a time, in seconds; null when it is none. */
export function timeOf(typed: string): number | null {
  const m = /^\s*(?:(\d{1,3}):)?(\d{1,4}(?:[.,]\d{1,3})?)\s*$/.exec(typed), seconds = m ? Number(m[2].replace(",", ".")) : NaN;
  return !m || (m[1] !== undefined && seconds >= 60) ? null : round(Number(m[1] ?? 0) * 60 + seconds);
}
