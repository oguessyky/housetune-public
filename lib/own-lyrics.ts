import { MOST_LETTERS, MOST_TIMED, parseLyrics, toLrc, type Line } from "./lrc.ts";

// Words the admin pasted or put right (D113). What is typed has no times, so each line gets the time it had, or one between its neighbours'.

const MOST_LINES = 1000, LIKE = 0.5;      // how many of the lines have to be the old ones before their times are used
const fold = (text: string) => text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** What was typed, as lyrics are kept; null when it is nothing, or far too much. `found`: the lyrics that were there. `kept`: they are the same ones, so they have their times. */
export function byHand(typed: string, found: string | null): { raw: string; kept: boolean } | null {
  const text = typed.replaceAll("\u0000", "").replace(/\r\n?/g, "\n").replace(/[^\S\n]+$/gm, "").trim(), lines = text.split("\n");
  // only the letters count, not the times before them
  if (!text || text.length > MOST_TIMED || text.replace(/[<[][\d:.]+[\]>]/g, "").length > MOST_LETTERS || lines.length > MOST_LINES) return null;
  if (parseLyrics(text).timed) return { raw: text, kept: false };
  const old = parseLyrics(found ?? "").timed, timed = old && retimed(lines.map((l) => l.trim()), old);
  return timed ? { raw: toLrc(timed), kept: true } : { raw: text, kept: false };
}

/** Which lines are still there: pairs of the old one and the new one, both in order. */
function same(old: string[], now: string[]): [number, number][] {
  const long = old.map(() => new Uint16Array(now.length + 1)).concat(new Uint16Array(now.length + 1));
  for (let i = old.length - 1; i >= 0; i--) for (let j = now.length - 1; j >= 0; j--) long[i][j] = old[i] === now[j] ? long[i + 1][j + 1] + 1 : Math.max(long[i + 1][j], long[i][j + 1]);
  const pairs: [number, number][] = [];
  for (let i = 0, j = 0; i < old.length && j < now.length;) {
    if (old[i] === now[j]) pairs.push([i++, j++]); else if (long[i + 1][j] >= long[i][j + 1]) i++; else j++;
  }
  return pairs;
}

function retimed(texts: string[], old: Line[]): Line[] | null {
  const pairs = same(old.map((l) => fold(l.text)), texts.map(fold)), still = pairs.filter(([, j]) => texts[j]).length, sung = (list: string[]) => list.filter(Boolean).length;
  // a short song with one line put right is still the same song; other words are not
  if (!still || still < LIKE * Math.min(sung(texts), sung(old.map((l) => l.text)))) return null;
  const made: Line[] = [], ends: [number, number][] = [...pairs, [old.length, texts.length]];
  let [i, j] = [0, 0];
  for (const [to, at] of ends) {
    const were = old.slice(i, to), new_ = texts.slice(j, at).filter((t, n, all) => t || were.length === all.length);      // an empty line that was typed says nothing about time
    const before = made.at(-1)?.time ?? 0, until = old[to]?.time ?? Math.max(before, were.at(-1)?.time ?? before) + 4 * (new_.length + 1), from = were[0]?.time ?? null;
    new_.forEach((text, n) => {
      if (were.length === new_.length) made.push({ time: were[n].time, text });
      else { const start = from ?? before + (until - before) / (new_.length + 1); made.push({ time: start + ((until - start) * n) / (new_.length + (from === null ? 0.001 : 0)), text }); }
    });
    if (to < old.length) made.push(old[to].text === texts[at] ? old[to] : { time: old[to].time, text: texts[at] });
    [i, j] = [to + 1, at + 1];
  }
  return made.map(({ time, text, words }) => ({ time, text, ...(words && { words }) }));
}
