import { execFile } from "node:child_process";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { promisify } from "node:util";
import type { Heard } from "./align.ts";
import { MOST_HELPERS, asks, earsKey, through } from "./helper.ts";
import type { Line } from "./lrc.ts";
import { seenIn, type Seen } from "./pictured.ts";
import { calmly } from "./calm.ts";
import { ADMIN } from "./side.ts";
import { toldIn } from "./timing.ts";

// The listening AI is a second container (D17): it is given a song's sound, and says which words it heard and when.

/** Raised when the listening gets better, so songs are listened to again. */
export const EARS_VERSION = 2;
/** The version of those that were also asked for parts in another language (D142). Only songs with a part that nothing explains are, so the others are not listened to again for it. */
export const EARS_PARTS = 3;
export type Told = { language: string; words: (Heard & { line: number })[] };
/** The parts of a song that are sung in another language than the rest, and what was heard there in it. */
export type Parts = { others: { language: string; from: number; to: number }[]; words: Told["words"] };
export type Where = { at: string; key: string; elsewhere?: boolean };
const LONGEST = 40 * 60;           // seconds of sound
const places = () => (process.env.HOUSETUNE_EARS ?? "").split(",").map((p) => p.trim()).filter((p) => URL.canParse(p));
/** Whether there is a listening AI at all. */
export const ears = () => ADMIN && places().length > 0 && !!earsKey();
/** The one to ask now: the first of them that is on and has nothing to do. `helpers`, the computers from Settings, stand before the server's own, which keeps its strength while
 *  another one works (D108), or works `alongside` (D151): then too no more songs go at once than there can be helpers, as each is held in memory. `going` work on a song of ours already, and `out` just went away. */
export async function earsNow(helpers: string[] = [], going: string[] = [], out: string[] = [], alongside = false): Promise<Where | null> {
  const known = [...new Set([...helpers, ...places()])], own = places().at(-1), key = earsKey();
  const all = known.filter((at) => !going.includes(at) && !out.includes(at) && !(at === own && going.length && (!alongside || going.length >= MOST_HELPERS)));
  if (!key) return null;
  // all are asked at once, so one that is off costs no time when another is there
  const free = all.map((at) => asks(new URL("/health", at), {}).then((r) => r?.status === 200 && !(JSON.parse(r.body) as { busy?: boolean }).busy).catch(() => false));
  for (const [i, is] of free.entries()) if (await is) return { at: all[i], key, elsewhere: all[i] !== own };
  return null;
}

/** Which language to listen for, told by the lyrics: a listener guesses wrong when a song starts without singing. */
export function hintOf(lyrics: string | null): "ja" | "zh" | "ko" | "latin" | null {
  const count = (of: RegExp) => lyrics?.match(of)?.length ?? 0;
  const kana = count(/[\p{Script=Hiragana}\p{Script=Katakana}]/gu), hangul = count(/\p{Script=Hangul}/gu), han = count(/\p{Script=Han}/gu), latin = count(/\p{Script=Latin}/gu) / 4;
  const most = Math.max(kana * 2 + (kana ? han : 0), hangul, kana ? 0 : han, latin);
  if (!most) return null;
  return most === latin ? "latin" : most === hangul ? "ko" : kana ? "ja" : "zh";
}

/** The same for a song's lyrics as they are kept. What a machine wrote down is in the language the machine took it for, so it says nothing. */
export const hintFrom = (source: string | null, lyrics: string | null) => (source === "heard" ? null : hintOf(lyrics));

/** The languages a title allows. It may be a translation or name a game, so it only tips a guess that is not sure. */
export function maybeIn(title: string): string[] {
  if (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(title)) return ["ja"];
  return /\p{Script=Hangul}/u.test(title) ? ["ko"] : /\p{Script=Han}/u.test(title) ? ["zh", "ja"] : [];
}

/** Whether what YouTube heard is in the language that is sung: as the AI heard it, or before that as the title has it. */
export function believed(words: string, language: string | null, title: string): boolean {
  const is = hintOf(words);
  if (language) return is === (["ja", "zh", "ko"].includes(language) ? language : "latin");
  return is !== "latin" || !maybeIn(title).length;
}

export function wordsIn(answer: unknown): Told {
  const { language, words } = (answer ?? {}) as { language?: unknown; words?: unknown };
  if (!Array.isArray(words)) throw new Error("the answer has no words");
  return { language: typeof language === "string" ? language.slice(0, 8) : "", words: words.slice(0, 20_000).map((w) => {
    const [text, at, , p, line] = w as unknown[];
    if (typeof text !== "string" || !Number.isFinite(at) || !Number.isFinite(p)) throw new Error("a word is not one");
    return { text: text.slice(0, 100), at: at as number, p: p as number, line: Number(line) || 0 };
  }).sort((a, b) => a.at - b.at) };
}

/** The same for those parts. An older listener does not know the question and says nothing of others: that is no answer. */
export function partsIn(answer: unknown): Parts {
  const { others } = (answer ?? {}) as { others?: unknown };
  if (!Array.isArray(others)) throw new Error("it does not know about parts yet");
  return { others: others.slice(0, 100).map((o) => {
    const { language, from, to } = (o ?? {}) as Record<string, unknown>;
    if (typeof language !== "string" || !Number.isFinite(from) || !Number.isFinite(to)) throw new Error("a part is not one");
    return { language: language.slice(0, 8), from: from as number, to: to as number };
  }), words: wordsIn(answer).words };
}
/** What was heard, with those parts as they were heard in their own language. */
export const withParts = <T extends Heard>(words: T[], { others, words: theirs }: Parts): (T | Told["words"][number])[] =>
  others.length ? [...words.filter((w) => !others.some((o) => w.at >= o.from && w.at < o.to)), ...theirs].sort((a, b) => a.at - b.at) : words;

/** "away" when it is not running, or busy: ask again later. */
export async function listenTo(sound: Buffer, hint: string | null, where: Where, maybe: string[] = []): Promise<Told | "away" | "failed"> {
  const told = await asked(`/listen${hint ? `?language=${hint}` : maybe.length ? `?maybe=${maybe.join(",")}` : ""}`, sound, where, wordsIn);
  return typeof told === "object" && told.language === "la" ? asked("/listen?language=en", sound, where, wordsIn) : told;      // nobody sings in Latin: it is what is guessed when the first voice is hardly one (D166)
}
/** Which parts are sung in another language than `language`, and their words. */
export const partsHeard = (sound: Buffer, language: string, where: Where) => asked(`/listen?language=${language}&parts=1`, sound, where, partsIn);
/** What is written in a video's picture. */
export const readIn = (video: string, where: Where): Promise<Seen | "away" | "failed"> => asked("/read", video, where, seenIn);
/** When each of these lines is sung. */
export function placeIn(sound: Buffer, lines: Line[], language: string | null, where: Where) {
  const head = Buffer.from(JSON.stringify({ language: language || "en", lines: lines.map((l) => [Math.round(l.time * 100) / 100, l.text]) })), size = Buffer.alloc(4);
  size.writeUInt32LE(head.length);
  return asked("/place", Buffer.concat([size, head, sound]), where, (answer) => toldIn(answer, lines.length));
}

/** `sound`: what is sent, or the file it is in. */
async function asked<T>(path: string, sound: Buffer | string, { at, key }: Where, read: (answer: unknown) => T): Promise<T | "away" | "failed"> {
  const size = typeof sound === "string" ? (await stat(/*turbopackIgnore: true*/ sound)).size : sound.length;
  return new Promise((done) => {
    const url = new URL(path, at);
    // not fetch: it gives up when an answer takes longer than five minutes, and a small server may need that
    const ask = through(url, { method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/octet-stream", "content-length": size }, timeout: 60 * 60_000 }, (answer) => {
      const parts: Buffer[] = [];
      answer.on("data", (d) => parts.push(d)).on("error", () => done("away")).on("end", () => {
        if (answer.statusCode === 503 || answer.statusCode === 401) { if (answer.statusCode === 401) console.warn("the listening AI has another EARS_KEY"); done("away"); return; }
        try { if (answer.statusCode !== 200) throw new Error(String(answer.statusCode)); done(read(JSON.parse(Buffer.concat(parts).toString()))); } catch (e) { console.warn("listening failed:", (e as Error).message); done("failed"); }
      });
    });
    ask.on("timeout", () => ask.destroy()).on("error", () => done("away"));
    if (typeof sound === "string") createReadStream(/*turbopackIgnore: true*/ sound).on("error", () => ask.destroy()).pipe(ask); else ask.end(sound);
  });
}

/** A song's sound as the AI takes it: one side, 16 000 numbers a second. */
export async function soundOf(file: string): Promise<Buffer> {
  const { stdout } = await promisify(execFile)(...calmly("ffmpeg", ["-v", "error", "-nostdin", "-i", file, "-map", "0:a:0", "-t", String(LONGEST), "-ac", "1", "-ar", "16000", "-f", "s16le", "-"]),
    { encoding: "buffer", maxBuffer: LONGEST * 32_000 + 1e6, timeout: 5 * 60_000 });
  return stdout;
}
