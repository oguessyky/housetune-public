import { execFile } from "node:child_process";
import { access, mkdir, rename, rm } from "node:fs/promises";
import { promisify } from "node:util";
import { calmly } from "./calm.ts";
import { query } from "./db.ts";
import { CONVERTED, smallFilm } from "./folders.ts";
import { smaller, tooLarge } from "./film-size.ts";
import { videoOf } from "./songs.ts";
import { FILM } from "./studies.ts";

// How large each video is, which only the admin sees, and a copy with 720 lines of those that are larger (D159). That copy is what is played; the large file only stays where it is.
// Until its copy is there a large video is `held`: the song plays without it.

const run = promisify(execFile), LONGEST = 8 * 3600_000;
type Kept = { running: boolean; again: boolean; tried: Set<string> };
const holder = globalThis as typeof globalThis & { housetuneFilms?: Kept };
const kept = (): Kept => (holder.housetuneFilms ??= { running: false, again: false, tried: new Set() });

export const largerAllowed = async (): Promise<boolean> => (await query<{ value: unknown }>("select value from settings where name = 'larger videos'"))[0]?.value === true;
export async function allowLarger(on: boolean): Promise<void> {
  await query("insert into settings (name, value) values ('larger videos', $1) on conflict (name) do update set value = $1", [JSON.stringify(on)]);
  if (on) await query("update films set held = false"); else kept().tried.clear();
  void fitVideos();
}

/** Looks at a video once, and says whether it may be played as it is. */
export async function measure(id: string, film: string, file: string): Promise<void> {
  let wide: number | null = null, high: number | null = null;
  try {
    const { stdout } = await run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "json", `file:${file}`], { timeout: 60_000 });
    ({ width: wide = null, height: high = null } = JSON.parse(stdout).streams[0] ?? {});
  } catch (e) { console.warn(`the size of the video of ${id} could not be read:`, (e as Error).message.slice(0, 200)); }
  await query(`insert into films (song_id, film, wide, high, held) select id, $2, $3, $4, $5 from songs where id = $1
     on conflict (song_id) do update set film = $2, wide = $3, high = $4, held = $5, small = false, failed = false`, [id, film, wide, high, tooLarge(wide, high) && !(await largerAllowed())]);
}

/** Knows every video's size, and makes the smaller copies one at a time, out of the way of everything else. */
export async function fitVideos(): Promise<void> {
  const k = kept();
  if (k.running) { k.again = true; return; }
  k.running = true;
  try {
    do {
      k.again = false;
      for (const s of await query<{ id: string; film: string }>(`select id, ${FILM} as film from songs s where not s.missing and s.problem is null and ${FILM} is not null and not exists (select from films f where f.song_id = s.id and f.film = ${FILM})`)) {
        const video = await videoOf(s.id);
        if (video) await measure(s.id, s.film, video.file);
      }
      const allowed = await largerAllowed(), all = (await query<{ id: string; wide: number; high: number; small: boolean; held: boolean }>(
        "select song_id as id, wide, high, small, held from films f join songs s on s.id = f.song_id where not s.missing and s.problem is null and wide is not null order by s.added_at desc, s.id")).filter((f) => tooLarge(f.wide, f.high));
      for (const f of all) {
        if (k.again) break;                                      // something is new, or the admin chose otherwise
        if (allowed) {
          if (f.small || f.held) await query("update films set small = false, held = false where song_id = $1", [f.id]);
          await rm(smallFilm(f.id), { force: true });
        } else if (f.small && await access(smallFilm(f.id)).then(() => true, () => false)) continue;
        else {
          await query("update films set small = false, held = true where song_id = $1", [f.id]);
          if (!k.tried.has(f.id)) { k.tried.add(f.id); await makeSmaller(f.id, f.wide, f.high); }
        }
      }
    } while (k.again);
  } catch (e) {
    console.error("fitting videos stopped:", e);
  } finally {
    k.running = false;
  }
}

async function makeSmaller(id: string, wide: number, high: number) {
  const video = await videoOf(id), to = smallFilm(id), part = `${to}.part`, [w, h] = smaller(wide, high);
  if (!video) return;
  try {
    await mkdir(CONVERTED, { recursive: true });
    // a phone's video is turned by a note in its file, so what is wide there may come out high: the longer side goes with the longer one
    await run(...calmly("ffmpeg", ["-nostdin", "-v", "error", "-y", "-threads", "2", "-i", `file:${video.file}`, "-map", "0:v:0", "-map", "0:a:0?", "-map_metadata", "0",
      "-vf", `scale='if(gt(iw,ih),${Math.max(w, h)},${Math.min(w, h)})':'if(gt(iw,ih),${Math.min(w, h)},${Math.max(w, h)})',setsar=1,format=yuv420p`, "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-maxrate", "3M", "-bufsize", "6M", "-threads", "2",
      "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-f", "mp4", `file:${part}`]), { timeout: LONGEST });
    await rename(part, to);
    await query("update films set small = true, held = false, failed = false where song_id = $1", [id]);
  } catch (e) {
    console.warn(`the video of ${id} could not be made smaller:`, (e as Error).message.slice(0, 300));
    await query("update films set failed = true where song_id = $1", [id]);
  } finally {
    await rm(part, { force: true });
  }
}

/** For the admin: how many videos are larger, and how far their copies are. */
export async function videoSizes(): Promise<{ larger: boolean; large: number; ready: number; failed: number }> {
  const [larger, all] = await Promise.all([largerAllowed(), query<{ wide: number; high: number; small: boolean; failed: boolean }>(
    "select wide, high, small, failed from films f join songs s on s.id = f.song_id where not s.missing and s.problem is null and wide is not null")]), large = all.filter((f) => tooLarge(f.wide, f.high));
  return { larger, large: large.length, ready: large.filter((f) => f.small).length, failed: large.filter((f) => !f.small && f.failed).length };
}
