import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir, opendir, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseFile, selectCover, type IAudioMetadata } from "music-metadata";
import { query } from "./db.ts";
import { fitVideos, measure } from "./films.ts";
import { CONVERTED, COVERS, IMPORTS, ROOTS, convertedFile, coverFile, type Root } from "./folders.ts";
import { kindOf, titleFromName } from "./formats.ts";
import { tieLinks } from "./links.ts";
import { readNames } from "./names.ts";
import { useNames } from "./own-names.ts";
import { REMOVED } from "./songs.ts";
import { learnRhythms } from "./rhythms.ts";
import { authorOf, idInName } from "./youtube.ts";

export type ScanState = { running: boolean; looked: number; changed: number; unreadable: number; error: string | null };
const kept = globalThis as typeof globalThis & { housetuneScan?: ScanState };
export const scanState = (): ScanState =>
  (kept.housetuneScan ??= { running: false, looked: 0, changed: 0, unreadable: 0, error: null });

const clean = (text: string | undefined) => (text ?? "").replaceAll("\u0000", "").trim();

/** Looks through both folders and brings the library up to date. One look at a time. */
export async function scan(): Promise<void> {
  const state = scanState();
  if (state.running) return;
  Object.assign(state, { running: true, looked: 0, changed: 0, unreadable: 0, error: null });
  try {
    await Promise.all([ROOTS.added, CONVERTED, COVERS].map((d) => mkdir(d, { recursive: true })));
    // the app's own songs first, so they are there even when the music folder cannot be read
    for (const root of ["added", "music"] as const) {
      await scanRoot(root, state);
      if (root === "added") await tieLinks();
    }
  } catch (e) {
    console.error("scan stopped:", e);
    state.error = (e as NodeJS.ErrnoException).code === "ENOENT"
      ? "The music folder was not found." : "The music folder could not be read to the end.";
  } finally {
    state.running = false;
  }
  void readNames();
  void learnRhythms();
  void fitVideos();
}

async function scanRoot(root: Root, state: ScanState) {
  const rows = await query<{ id: string; path: string; size: string; mtime_ms: string; missing: boolean; problem: string | null }>(
    "select id, path, size, mtime_ms, missing, problem from songs where root = $1", [root]);
  const known = new Map(rows.map((r) => [r.path, r]));
  const back: string[] = [];
  const files = walk(ROOTS[root], "");
  const worker = async () => {
    for (let next = await files.next(); !next.done; next = await files.next()) {
      const file = next.value, before = known.get(file);
      known.delete(file);
      state.looked++;
      const info = await stat(path.join(/*turbopackIgnore: true*/ ROOTS[root], file)).catch(() => null);
      if (!info) { if (before) known.set(file, before); continue; }
      if (before && Number(before.size) === info.size && Number(before.mtime_ms) === Math.trunc(info.mtimeMs)) {
        if (before.missing) back.push(before.id);
        continue;
      }
      if (before?.problem === REMOVED) continue;      // it was taken out, and stays out when its file changes
      const { problem } = await addFile(root, file);
      if (problem) state.unreadable++; else state.changed++;
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  // reached only when the whole folder was read, so a folder that is unplugged hides nothing
  const gone = [...known.values()].filter((r) => !r.missing).map((r) => r.id);
  if (gone.length) await query("update songs set missing = true where id = any($1)", [gone]);
  if (back.length) await query("update songs set missing = false where id = any($1)", [back]);
}

async function* walk(root: string, inside: string): AsyncGenerator<string> {
  for await (const entry of await opendir(path.join(/*turbopackIgnore: true*/ root, inside))) {
    if (entry.name.startsWith(".") || entry.name.startsWith("@")) continue;   // hidden, and a NAS's own folders
    const file = path.posix.join(inside, entry.name);
    if (entry.isDirectory()) yield* walk(root, file);
    else if (entry.isFile() && kindOf(entry.name)) yield file;
  }
}

type Added = { id: string; problem: string | null };
const reading = new Map<string, Promise<Added>>();

/** Reads one file into the library. A scan and an upload reaching the same file read it once. */
export function addFile(root: Root, file: string): Promise<Added> {
  const key = `${root}/${file}`;
  const already = reading.get(key);
  if (already) return already;
  const work = readSong(root, file).finally(() => reading.delete(key));
  reading.set(key, work);
  return work;
}

/** A file that cannot be played is remembered with its problem, so it is not read every time. */
async function readSong(root: Root, file: string): Promise<Added> {
  const [before] = await query<{ id: string }>("select id from songs where root = $1 and path = $2", [root, file]);
  const id = before?.id ?? randomUUID();
  const full = path.join(/*turbopackIgnore: true*/ ROOTS[root], file), name = path.basename(file);
  const info = await stat(full);
  const converted = kindOf(name) === "convert";
  let tags: IAudioMetadata | null = null, problem: string | null = null;
  try {
    tags = await parseFile(full, { duration: true });
    if (converted) await toMp3(full, convertedFile(id));
    else if (!tags.format.duration && !tags.format.codec) problem = "no sound was found in it";
  } catch (e) {
    console.warn(`could not read ${file}:`, (e as Error).message);
    problem = "it could not be read";
  }
  const imported = root === "added" && file.startsWith(`${IMPORTS}/`) && idInName(name);
  const named = titleFromName(imported ? name.replace(` [${imported}]`, "") : name), title = clean(tags?.common.title);
  const picture = selectCover(tags?.common.picture);
  const coverType = picture ? pictureType(picture.data) : null;
  if (picture && coverType) await writeFile(coverFile(id), picture.data);

  await query(
    `insert into songs (id, root, path, size, mtime_ms, title, artist, album, track, duration, converted,
                        cover_type, embedded_lyrics, problem, video)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
     on conflict (root, path) do update set size = $4, mtime_ms = $5, title = $6, artist = $7, album = $8,
       track = $9, duration = $10, converted = $11, cover_type = $12, embedded_lyrics = $13, problem = $14,
       video = $15, missing = false, read_by = 0`,
    [id, root, file, info.size, Math.trunc(info.mtimeMs), title || named.title,
      (imported ? authorOf(clean(tags?.common.artist)) || named.artist : clean(tags?.common.artist) || (title ? "" : named.artist)), clean(tags?.common.album),
      tags?.common.trackNumber ?? 0, tags?.format.duration ?? null, converted, coverType, lyricsIn(tags), problem,
      converted && tags?.format.hasVideo === true]);
  await useNames(id);
  await query("delete from rhythms where song_id = $1", [id]);      // read again only when its file is new or changed
  await query("delete from heard where song_id = $1 and by = 'ears'", [id]);
  await query("delete from parts where song_id = $1", [id]);
  await query("delete from studies where song_id = $1", [id]);
  await query("delete from placed where song_id = $1", [id]);
  await query("delete from films where song_id = $1", [id]);
  if (converted && !problem && tags?.format.hasVideo === true) await measure(id, file, full);
  return { id, problem };
}

function lyricsIn(tags: IAudioMetadata | null): string | null {
  for (const tag of tags?.common.lyrics ?? []) {
    const timed = (tag.syncText ?? []).filter((l) => l.timestamp !== undefined);
    if (timed.length) return clean(timed.map((l) => `[${stamp(l.timestamp! / 1000)}]${l.text}`).join("\n"));
  }
  return clean(tags?.common.lyrics?.find((t) => t.text)?.text) || null;
}

const stamp = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${(s % 60).toFixed(2).padStart(5, "0")}`;

/** The kind of picture, from its first bytes and not from what the file claims. */
function pictureType(data: Uint8Array): string | null {
  const start = Buffer.from(data.subarray(0, 12)).toString("latin1");
  if (start.startsWith("\xff\xd8\xff")) return "image/jpeg";
  if (start.startsWith("\x89PNG")) return "image/png";
  if (start.startsWith("GIF8")) return "image/gif";
  return start.startsWith("RIFF") && start.endsWith("WEBP") ? "image/webp" : null;
}

/** Keeps a video's sound only (D5). The unfinished file has another name until it is whole. */
async function toMp3(from: string, to: string) {
  const part = `${to}.part`;
  try {
    await new Promise<void>((done, fail) => {
      const run = spawn("ffmpeg", ["-nostdin", "-v", "error", "-y", "-i", `file:${from}`, "-map", "0:a:0", "-vn",
        "-c:a", "libmp3lame", "-q:a", "2", "-f", "mp3", `file:${part}`], { stdio: ["ignore", "ignore", "pipe"] });
      let said = "";
      run.stderr.on("data", (d) => { said = (said + d).slice(-500); });
      run.on("error", fail);
      run.on("close", (code) => (code === 0 ? done() : fail(new Error(said.trim() || `ffmpeg stopped (${code})`))));
    });
    await rename(part, to);
  } finally {
    await rm(part, { force: true });
  }
}
