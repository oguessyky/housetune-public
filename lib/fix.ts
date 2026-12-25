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

const linesIn = (raw: string | null): Line[] => { const { timed, plain } = parseLyrics(raw ?? ""); return (timed ?? plain.split("\n").map((text): Line => ({ time: -1, text: text.trim() }))).filter((l) => l.text); };
/** The line that is sung at a time. */
export function partOf(raw: string | null, at: number | null): string | null {
  return at === null ? null : parseLyrics(raw ?? "").timed?.findLast((l) => l.text && l.time <= at + 0.3)?.text ?? null;
}

/** `was` null: the line is new. `now` null: it was taken out. `by`: the same words, so much later. `at` null: it has no time. */
export type Change = { at: number | null; was: string | null; now: string | null; by?: number };
const HEARD = 0.1;           // seconds that a line has to move before it did
const CLOSE = 1.5;           // and that two lines are apart at most to be the same one
/** What is different between two versions of the lyrics, line by line. */
export function changedIn(before: string | null, after: string): Change[] {
  const old = linesIn(before), now = linesIn(after), long = Array.from({ length: old.length + 1 }, () => new Uint16Array(now.length + 1)), when = (l: Line) => (l.time < 0 ? null : l.time);
  for (let i = old.length - 1; i >= 0; i--) for (let j = now.length - 1; j >= 0; j--) long[i][j] = old[i].text === now[j].text ? long[i + 1][j + 1] + 1 : Math.max(long[i + 1][j], long[i][j + 1]);
  const all: Change[] = [], gone: Line[] = [], come: Line[] = [];
  /** Between two lines that stayed: one that starts where another one did is that line with other words. */
  const close = () => {
    while (gone.length || come.length) {
      const [a, b] = [gone[0], come[0]], beside = a && b && (a.time < 0 || b.time < 0 || Math.abs(a.time - b.time) < CLOSE);
      if (beside) all.push({ at: when(b), was: gone.shift()!.text, now: come.shift()!.text });
      else if (!b || (a && a.time <= b.time)) all.push({ at: when(a), was: gone.shift()!.text, now: null });
      else all.push({ at: when(b), was: null, now: come.shift()!.text });
    }
  };
  for (let i = 0, j = 0; i < old.length || j < now.length;) {
    if (i < old.length && j < now.length && old[i].text === now[j].text) {
      close();
      const by = Math.round((now[j].time - old[i].time) * 100) / 100;
      if (old[i].time >= 0 && now[j].time >= 0 && Math.abs(by) >= HEARD) all.push({ at: now[j].time, was: old[i].text, now: now[j].text, by });
      i++; j++;
    } else if (j >= now.length || (i < old.length && long[i + 1][j] >= long[i][j + 1])) gone.push(old[i++]); else come.push(now[j++]);
  }
  close();
  return all;
}
/** The same in a few words. */
export function countOf(changes: Change[]): string {
  const n = { changed: 0, moved: 0, added: 0, "taken out": 0 };
  for (const c of changes) n[c.was === null ? "added" : c.now === null ? "taken out" : c.by === undefined ? "changed" : "moved"]++;
  return Object.entries(n).filter(([, k]) => k).map(([is, k], i) => `${k} ${i ? "" : k === 1 ? "line " : "lines "}${is}`).join(", ");
}
