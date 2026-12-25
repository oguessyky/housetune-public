/** A piece of a line and when it is sung. Joined, they are the line. */
export type TimedWord = { text: string; at: number };
/** `until`: nobody sings from its time until then (lib/breaks.ts), and its dots go at `gone`. `second`: the line in another language.
 *  `maybe`: it is written there, and nobody heard it yet in a version that goes its own way. */
export type Line = { maybe?: true; time: number; text: string; words?: TimedWord[]; until?: number; gone?: [number, number, number]; second?: string };
export type Lyrics = { timed: Line[] | null; plain: string };

const STAMP = /^\s*\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/;
const WORD_STAMP = /<(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)>/g;

/** Reads LRC lyrics. Lyrics with no times come back as plain text, exactly as written. */
export function parseLyrics(raw: string): Lyrics {
  const text = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trim();
  const offset = Number(/^\[offset:\s*([+-]?\d+)\s*\]/im.exec(text)?.[1] ?? 0) / 1000;
  const timed: Line[] = [], seconds = (m: string, s: string) => Number(m) * 60 + Number(s.replace(":", "."));
  for (const line of text.split("\n")) {
    const times: number[] = [];
    let rest = line;
    for (let m = STAMP.exec(rest); m; m = STAMP.exec(rest)) {
      times.push(seconds(m[1], m[2]));
      rest = rest.slice(m[0].length);
    }
    const words = rest.replace(WORD_STAMP, "").trim();
    const stamps = [...rest.matchAll(WORD_STAMP)], own: TimedWord[] = stamps.map((m, i) => ({ at: Math.max(0, seconds(m[1], m[2]) - offset),
      text: rest.slice(m.index + m[0].length, stamps[i + 1]?.index) })).filter((w) => w.text.trim());
    // words before the first time, or a line sung twice, have times that cannot be used
    const whole = times.length === 1 && own.length > 1 && own.map((w) => w.text).join("").trim() === words;
    for (const time of times) timed.push({ time: Math.max(0, time - offset), text: words, ...(whole && { words: own }) });
  }
  if (!timed.length) return { timed: null, plain: text };
  timed.sort((a, b) => a.time - b.time);
  const maybe = new Set(/^\[maybe:([\d. ]+)\]/m.exec(text)?.[1].split(" "));
  if (maybe.size) for (const l of timed) if (maybe.has(l.time.toFixed(2))) l.maybe = true;
  return { timed, plain: timed.map((l) => l.text).join("\n") };
}

/** How much someone may write for one song, and how much it may be when each word has its time. */
export const MOST_LETTERS = 20_000, MOST_TIMED = 200_000;
/** Lyrics as they are typed: a line for each line, without times. */
export function toEdit(raw: string | null): string {
  const { timed, plain } = parseLyrics(raw ?? "");
  return timed ? timed.map((l) => l.text).join("\n") : plain;
}

/** Lyrics without the lines nobody has heard yet, for as long as the AI has not said whether they are sung. */
export function certain(raw: string): string {
  const [, times] = /^\[maybe:([\d. ]+)\]\n/.exec(raw) ?? [];
  if (!times) return raw;
  const maybe = new Set(times.split(" "));
  return raw.split("\n").slice(1).filter((l) => { const [, m, s] = STAMP.exec(l) ?? []; return !m || !maybe.has((Number(m) * 60 + Number(s)).toFixed(2)); }).join("\n");
}

/** The line being sung at `time`: the last one that has started, or -1 before the first. */
export function activeLine(lines: { time: number }[], time: number): number {
  let low = 0, high = lines.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (lines[mid].time <= time) low = mid + 1; else high = mid;
  }
  return low - 1;
}

/** How many lines each one is away from the one at `now`: 0 for that one, and 3 for all that are further. */
export function stepsAway(lines: Line[], now: number): number[] {
  const steps = lines.map(() => 3);
  if (now >= 0) steps[now] = 0;
  for (const by of [1, -1]) for (let i = now + by, n = 1; i >= 0 && i < lines.length && n <= 3; i += by) { steps[i] = n; if (lines[i].text) n++; }
  return steps;
}

const stamp = (s: number) => `${String(Math.floor(Math.round(s * 100) / 6000)).padStart(2, "0")}:${((Math.round(s * 100) % 6000) / 100).toFixed(2).padStart(5, "0")}`;
/** As a lyrics file, with a time before each word where it is known. Its first line says which ones nobody has heard yet. */
export const toLrc = (lines: Line[]) => (lines.some((l) => l.maybe) ? `[maybe:${lines.filter((l) => l.maybe).map((l) => (Math.round(l.time * 100) / 100).toFixed(2)).join(" ")}]\n` : "") + lines.map((l) => `[${stamp(l.time)}]${l.words ? l.words.map((w) => `<${stamp(w.at)}>${w.text}`).join("") : l.text}`).join("\n");
