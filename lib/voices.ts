import type { Line } from "./lrc.ts";
import { singing, type Part } from "./singing.ts";

/** What one singer sings while a turn is on. The second is the other one. */
export type Row = { voice: 1 | 2; parts: Part[] };
/** What karaoke shows at one time: a line, or two when two people sing. Without rows nobody does, `until` then. */
export type Turn = { time: number; until?: number; gone?: Line["gone"]; rows: Row[] };

const LAPS = 0.8;          // seconds a line has to go on after the next one starts, before they are taken to be sung together

/** A line's words, and those in brackets apart: that is how the other singer is written down. */
function rowsOf(parts: Part[]): Row[] {
  const one: Part[] = [], two: Part[] = [];
  let inside = false;
  for (const part of parts) {
    // a word may hold both the end of one and the start of the other
    for (const piece of part.text.split(/([(（)）])/)) {
      if (/^[(（]$/.test(piece)) inside = true;
      else if (/^[)）]$/.test(piece)) inside = false;
      else if (piece.trim()) (inside ? two : one).push({ ...part, text: piece });
      else if (piece) { const last = (inside ? two : one).at(-1); if (last && !/\s$/.test(last.text)) last.text += piece; }
    }
  }
  return [...(one.length ? [{ voice: 1 as const, parts: one }] : []), ...(two.length ? [{ voice: 2 as const, parts: two }] : [])];
}

/** What is seen while a turn is on (-1: before the first): the one before it, this one, and the next one that has words. A pause is only seen while it is on. */
export function turnsShown(turns: Turn[], now: number): { i: number; is: "past" | "now" | "after" }[] {
  const words = (from: number) => turns.findIndex((t, i) => i >= from && t.rows.length), on = turns[now], at = on?.rows.length || on?.until ? now : turns.findIndex((t, i) => i > now && (t.rows.length || t.until));
  const all = [[turns.findLastIndex((t, i) => i < (at < 0 ? turns.length : at) && t.rows.length), "past"], [at, "now"], [at < 0 ? -1 : words(at + 1), "after"]] as const;
  return all.filter(([i]) => i >= 0).map(([i, is]) => ({ i, is }));
}

export function turnsOf(lines: Line[]): Turn[] {
  const turns: Turn[] = [];
  let ends = -Infinity;
  lines.forEach((line, i) => {
    const parts = singing(line.text, line.time, lines.find((l, n) => n > i && l.time > line.time)?.time ?? line.time + 8, line.words), rows = rowsOf(parts), before = turns.at(-1);
    if (before?.rows.length === 1 && rows.length === 1 && (ends - line.time > LAPS || line.time - before.time < 0.05)) {
      before.rows.push({ voice: before.rows[0].voice === 1 ? 2 : 1, parts: rows[0].parts });
      ends = Math.max(ends, parts.at(-1)?.to ?? 0);
      return;
    }
    turns.push({ time: line.time, ...(line.until && { until: line.until, gone: line.gone }), rows });
    // where the last word starts, and a little: how long it is held is not known
    ends = line.words?.length ? line.words.at(-1)!.at + 0.3 : -Infinity;
  });
  return turns;
}
