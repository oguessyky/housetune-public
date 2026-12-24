import { execFile, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir, rename, rm } from "node:fs/promises";
import type http from "node:http";
import path from "node:path";
import { once } from "node:events";
import { promisify } from "node:util";
import { query } from "./db.ts";
import type { Where } from "./ears.ts";
import { PARTS, partFile } from "./folders.ts";
import { through } from "./helper.ts";
import type { Stretch } from "./align.ts";

// A song's two parts, made once by the AI next door (D52): the music without its singer, and the singer alone.

/** Raised when they are made in a better way, so they are made again. */
export const PARTS_VERSION = 1;
const LONGEST = 20 * 60, RATE = 44_100;

/** Makes them. "away" when the AI is not running, or busy: ask again later. */
export async function makeParts(id: string, file: string, where: Where): Promise<"made" | "failed" | "away"> {
  const { stdout: song } = await promisify(execFile)("ffmpeg", ["-v", "error", "-nostdin", "-i", file, "-map", "0:a:0", "-t", String(LONGEST + 1), "-ac", "2", "-ar", String(RATE), "-f", "s16le", "-"],
    { encoding: "buffer", maxBuffer: (LONGEST + 2) * RATE * 4, timeout: 5 * 60_000 });
  let made: "made" | "failed" | "away" = "failed";
  if (song.length && song.length <= LONGEST * RATE * 4) {
    await mkdir(PARTS, { recursive: true });
    const names = ["band", "voice"].map((what) => path.join(/*turbopackIgnore: true*/ PARTS, `.part-${randomUUID()}-${what}.m4a`));
    try {
      made = await fetchParts(song, names, where);
      if (made === "made") { await rename(names[0], partFile(id, "band")); await rename(names[1], partFile(id, "voice")); }
    } finally { await Promise.all(names.map((n) => rm(n, { force: true }))); }
  }
  if (made !== "away") await query(`insert into parts (song_id, version, there) select id, $2, $3 from songs where id = $1
     on conflict (song_id) do update set version = $2, there = $3, made_at = now()`, [id, PARTS_VERSION, made === "made"]);
  return made;
}

async function fetchParts(song: Buffer, [band, voice]: string[], { at, key }: Where): Promise<"made" | "failed" | "away"> {
  const ask = through(new URL("/part", at), { method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/octet-stream", "content-length": song.length }, timeout: 60 * 60_000 });
  ask.on("timeout", () => ask.destroy()).on("error", () => { /* it went away: seen below, or after the answer came */ }).end(song);
  let answer: http.IncomingMessage;
  try { [answer] = await once(ask, "response") as [http.IncomingMessage]; } catch { return "away"; }
  if (answer.statusCode !== 200) { answer.resume(); return answer.statusCode === 503 || answer.statusCode === 401 ? "away" : "failed"; }
  // four sides come in turn, and are written as two songs while they come
  const run = spawn("ffmpeg", ["-v", "error", "-nostdin", "-y", "-f", "s16le", "-ar", String(RATE), "-ac", "4", "-i", "pipe:0",
    "-filter_complex", "[0:a]asplit[a][b];[a]pan=stereo|c0=c0|c1=c1[band];[b]pan=stereo|c0=c2|c1=c3[voice]",
    "-map", "[band]", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", band, "-map", "[voice]", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", voice], { stdio: ["pipe", "ignore", "pipe"] });
  let said = "", came = 0;
  run.stderr.on("data", (d) => { said = (said + d).slice(-500); });
  run.stdin.on("error", () => { /* it stopped by itself, and its code says so */ });
  const closed = once(run, "close");
  try {
    for await (const piece of answer) { came += (piece as Buffer).length; if (!run.stdin.write(piece)) await Promise.race([once(run.stdin, "drain"), closed]); }
  } catch { /* cut off: less came than was asked for */ }
  run.stdin.end();
  const [code] = await closed;
  if (code === 0 && came === song.length * 2) return "made";
  console.warn("a song could not be parted:", said.trim() || `${came} of ${song.length * 2} came`);
  return came < song.length * 2 && code === 0 ? "away" : "failed";
}

/** Where a part is, when it is there. */
export async function partOf(id: string, what: "band" | "voice") {
  const [row] = await query<{ there: boolean }>("select p.there from parts p join songs s on s.id = p.song_id where song_id = $1 and version >= $2 and not s.missing", [id, PARTS_VERSION]);
  return row?.there ? { file: partFile(id, what), mime: "audio/mp4" } : undefined;
}
export const keepSung = (id: string, sung: Stretch[]) => query("update parts set sung = $2 where song_id = $1", [id, JSON.stringify(sung)]);
/** From when to when there is singing; null while that is not known. */
export const sungOf = async (id: string) => (await query<{ sung: Stretch[] | null }>("select sung from parts where song_id = $1 and there", [id]))[0]?.sung ?? null;
/** Whether karaoke can have them: they are there, they are on their way, or there will be none. */
export async function partsState(id: string): Promise<"here" | "none" | "unknown"> {
  const [row] = await query<{ there: boolean | null }>("select p.there from songs s left join parts p on p.song_id = s.id and p.version >= $2 where s.id = $1 and not s.missing and s.problem is null", [id, PARTS_VERSION]);
  return !row || row.there === false ? "none" : row.there ? "here" : "unknown";
}
