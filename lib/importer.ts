import { execFile, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { access, mkdir, readdir, rename, rm } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { query } from "./db.ts";
import { fitVideos } from "./films.ts";
import { IMPORTS, ROOTS, VIDEOS } from "./folders.ts";
import { addFile } from "./library.ts";
import { readNames } from "./names.ts";
import { learnRhythms } from "./rhythms.ts";
import { MOST_A_DAY, kept, restored } from "./links.ts";
import { listenAll, wantHeard } from "./words.ts";
import { fileNameFor, linkOf } from "./youtube.ts";

const LONGEST = 15 * 60_000;
const holder = globalThis as typeof globalThis & { housetuneImporting?: boolean };

/** Imports the links that were asked for, one at a time; also picks up what a restart interrupted. */
export async function importWanted(): Promise<void> {
  if (holder.housetuneImporting) return;
  holder.housetuneImporting = true;
  const k = kept(), folder = path.join(/*turbopackIgnore: true*/ ROOTS.added, IMPORTS);
  try {
    await restored();
    await mkdir(folder, { recursive: true });
    await mkdir(VIDEOS, { recursive: true });
    for (const dir of [folder, VIDEOS]) for (const name of await readdir(dir))      // half a download from before
      if (name.startsWith(".part-")) await rm(path.join(/*turbopackIgnore: true*/ dir, name), { recursive: true, force: true });
    for (;;) {
      const [link] = await query<{ video_id: string; title: string | null; author: string | null; wanted: boolean; music: boolean; sound_only: boolean; video_wanted: boolean; video_file: string | null; song_path: string | null }>(
        `select l.video_id, l.title, l.author, l.wanted, l.music, l.sound_only, l.video_wanted, l.video_file, s.path as song_path
           from links l left join songs s on s.id = l.song_id and s.root = 'added' and not s.missing and s.problem is null
          where l.wanted or (l.video_wanted and not l.music) or (l.video_file is not null and not l.video_sound and l.video_problem is null and not l.music and s.id is not null)
          order by l.wanted desc, l.added_at, l.video_id limit 1`);
      if (!link) break;
      if (link.wanted || link.video_wanted) {
        const [{ n }] = await query<{ n: number }>("select count(*)::int as n from links where fetched_at > now() - interval '1 day'");
        k.full = n >= MOST_A_DAY;
        if (k.full) break;                                    // instrumentation.ts asks again now and then
        await query("update links set fetched_at = now() where video_id = $1", [link.video_id]);
      }
      k.working = link.video_id;
      let song: string | null = null, problem: string | null = null;
      if (!link.wanted && !link.video_wanted) {
        try {
          await joinSound(link.video_file!, link.song_path!);
          await query("update links set video_sound = true where video_id = $1", [link.video_id]);
          void fitVideos();
          void listenAll();           // its words may stand in the picture
        } catch (e) {
          console.warn(`the sound of ${link.video_id} could not be put in its video:`, (e as Error).message);
          await query("update links set video_problem = $2 where video_id = $1", [link.video_id, "The song could not be put into its video."]);
        }
        continue;
      }
      if (!link.wanted) {
        let file: string | null = null;
        try {
          file = await fetchVideo(link.video_id, link.title, link.author);
        } catch (e) {
          console.warn(`video of ${link.video_id} failed:`, (e as Error).message);
          problem = reason((e as Error).message);
        }
        await query("update links set video_wanted = false, video_problem = $2, video_file = coalesce($3, video_file), video_sound = false where video_id = $1", [link.video_id, problem, file]);
        continue;
      }
      try {
        song = await importOne(folder, link.video_id, link.title, link.author, !link.music && !link.sound_only && !link.video_file);
      } catch (e) {
        console.warn(`import of ${link.video_id} failed:`, (e as Error).message);
        problem = reason((e as Error).message);
      }
      await query("update links set wanted = false, problem = $2, song_id = coalesce($3, song_id) where video_id = $1", [link.video_id, problem, song]);
    }
  } catch (e) {
    console.error("importing stopped:", e);
  } finally {
    k.working = null;
    holder.housetuneImporting = false;
  }
}

async function importOne(folder: string, id: string, title: string | null, author: string | null, film: boolean): Promise<string> {
  const part = path.join(/*turbopackIgnore: true*/ folder, `.part-${randomUUID()}`);
  await mkdir(part);
  try {
    const inside = (name: string) => path.join(/*turbopackIgnore: true*/ part, name);
    let said = "", whole = false;
    if (film) try { said = await download(id, part, FILM); await takeSound(inside); whole = true; } catch (e) {
      const why = (e as Error).message;
      if (reason(why) !== LATER) throw e;                     // it is not there at all, so its sound is not either
      console.warn(`${id} is imported without its video:`, why);
    }
    if (!whole) said = await download(id, part, SOUND);
    if (!title) title = said || id;
    const name = fileNameFor({ id, title, author }), video = fileNameFor({ id, title, author }, "mp4");
    if (whole) {
      await rename(inside("song.mp4"), path.join(/*turbopackIgnore: true*/ VIDEOS, video));
      await query("update links set video_file = $2, video_sound = true, video_wanted = false, video_problem = null where video_id = $1", [id, video]);
    }
    await rename(path.join(/*turbopackIgnore: true*/ part, "song.m4a"), path.join(/*turbopackIgnore: true*/ folder, name));
    const { id: song, problem } = await addFile("added", `${IMPORTS}/${name}`);
    if (problem) throw new Error(problem);
    void readNames();
    void learnRhythms();
    void fitVideos();
    void wantHeard([song]);
    return song;
  } finally {
    await rm(part, { recursive: true, force: true });
  }
}

async function fetchVideo(id: string, title: string | null, author: string | null): Promise<string> {
  const part = path.join(/*turbopackIgnore: true*/ VIDEOS, `.part-${randomUUID()}`);
  await mkdir(part);
  try {
    const said = await download(id, part, PICTURE), name = fileNameFor({ id, title: title || said || id, author }, "mp4");
    await rename(path.join(/*turbopackIgnore: true*/ part, "song.mp4"), path.join(/*turbopackIgnore: true*/ VIDEOS, name));
    return name;
  } finally {
    await rm(part, { recursive: true, force: true });
  }
}

/** Takes the song out of a video that was downloaded, on this device: as it is, with its picture and names. */
async function takeSound(inside: (name: string) => string): Promise<void> {
  const video = inside("song.mp4"), picture = await access(inside("song.jpg")).then(() => true, () => false);
  const kind = (await tool("ffprobe", ["-v", "error", "-select_streams", "a:0", "-show_entries", "stream=codec_name", "-of", "csv=p=0", video])).trim();
  if (!kind) throw new Error("there is no sound in this video");
  await tool("ffmpeg", ["-v", "error", "-nostdin", "-y", "-i", video, ...(picture ? ["-i", inside("song.jpg")] : []), "-map", "0:a:0",
    ...(picture ? ["-map", "1:v:0", "-c:v", "copy", "-disposition:v:0", "attached_pic"] : []), "-map_metadata", "0", ...(kind.startsWith("aac") ? ["-c:a", "copy"] : ["-c:a", "aac", "-b:a", "192k"]),
    "-movflags", "+faststart", inside("song.m4a")]);
}

/** Puts a song into its video, as it is, so that watching loads one file and not two. */
async function joinSound(name: string, song: string): Promise<void> {
  const video = path.join(/*turbopackIgnore: true*/ VIDEOS, name), part = path.join(/*turbopackIgnore: true*/ VIDEOS, `.part-${randomUUID()}`), whole = path.join(/*turbopackIgnore: true*/ part, "whole.mp4");
  if ((await tool("ffprobe", ["-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", video])).trim()) return;      // it is in there already
  await mkdir(part);
  try {
    await tool("ffmpeg", ["-v", "error", "-nostdin", "-i", video, "-i", path.join(/*turbopackIgnore: true*/ ROOTS.added, song),
      "-map", "0:v:0", "-map", "1:a:0", "-map_metadata", "0", "-c", "copy", "-movflags", "+faststart", whole]);
    await rename(whole, video);
  } finally {
    await rm(part, { recursive: true, force: true });
  }
}
const tool = async (name: string, args: string[]) => (await promisify(execFile)(name, args, { timeout: 5 * 60_000 })).stdout;

/** The sound only, as YouTube has it where it can, with the cover and names written into the file. */
const SOUND = ["--format", "bestaudio[ext=m4a]/bestaudio/best", "--extract-audio", "--audio-format", "m4a",
  "--embed-metadata", "--embed-thumbnail", "--convert-thumbnails", "jpg", "--max-filesize", "500M"];
/** A video with its sound: one download, and the song is taken out of it here. */
const FILM = ["--format", "bestvideo[height<=720][vcodec^=avc1]+bestaudio[ext=m4a]/bestvideo[height<=720]+bestaudio/best[height<=720]/best", "--merge-output-format", "mp4",
  "--remux-video", "mp4", "--embed-metadata", "--write-thumbnail", "--convert-thumbnails", "jpg", "--max-filesize", "1G"];
/** The picture only: the song has the sound. 720 lines are plenty behind lyrics, and H.264 plays everywhere. */
const PICTURE = ["--format", "bestvideo[height<=720][vcodec^=avc1]/bestvideo[height<=720]/best[height<=720]/best",
  "--remux-video", "mp4", "--max-filesize", "1G"];

function download(id: string, part: string, what: string[]): Promise<string> {
  return new Promise((done, fail) => {
    const run = spawn(/*turbopackIgnore: true*/ process.env.HOUSETUNE_YTDLP ?? "yt-dlp", [
      "--ignore-config", "--no-playlist", "--no-progress", "--js-runtimes", "node",
      ...what, "--match-filters", "!is_live", "--retries", "3",
      "--print", "after_move:title", "--output", path.join(/*turbopackIgnore: true*/ part, "song.%(ext)s"), "--", linkOf(id),
    ], { stdio: ["ignore", "pipe", "pipe"], timeout: LONGEST });
    let out = "", errors = "";
    run.stdout.on("data", (d) => { out = (out + d).slice(-2000); });
    run.stderr.on("data", (d) => { errors = (errors + d).slice(-2000); });
    run.on("error", fail);
    run.on("close", (code) => (code === 0 && out.trim() ? done(out.trim().split("\n").pop()!) : fail(new Error(errors.trim() || `yt-dlp stopped (${code})`))));
  });
}

const LATER = "It could not be downloaded. Try again later.";
function reason(said: string): string {
  if (/unavailable|private|removed|terminated|not available|404/i.test(said)) return "This video is not available.";
  if (/sign in|log ?in|cookies|members-only|premium/i.test(said)) return "YouTube only gives this video to people who are signed in.";
  return LATER;
}
