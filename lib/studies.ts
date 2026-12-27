import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";
import { gzip } from "node:zlib";
import { calmly } from "./calm.ts";
import { query } from "./db.ts";
import { STUDY } from "./scene.ts";
import { ADMIN } from "./side.ts";
import { videoOf } from "./songs.ts";

const run = promisify(execFile), squeeze = promisify(gzip);
const WATCH = path.join(/*turbopackIgnore: true*/ process.env.HOUSETUNE_TOOLS ?? path.join(/*turbopackIgnore: true*/ process.cwd(), "lib"), "watch.ts");
type Kept = { running: boolean; again: boolean; next: string[] };
const holder = globalThis as typeof globalThis & { housetuneStudies?: Kept };
const kept = (): Kept => (holder.housetuneStudies ??= { running: false, again: false, next: [] });

/** The video of a song, by name: another one is studied again. */
export const FILM = "case when s.video then s.path else (select l.video_file from links l where l.song_id = s.id and l.video_sound and not l.music limit 1) end";
const UNKNOWN = `not s.missing and s.problem is null and ${FILM} is not null and not exists (select from studies t where t.song_id = s.id and t.version >= ${STUDY} and t.film = ${FILM})`;

/** Looks through every video that was not studied yet (D118), one at a time and out of the way of everything else. */
export async function studyVideos(): Promise<void> {
  const k = kept();
  if (k.running) { k.again = true; return; }
  k.running = true;
  try {
    do {
      k.again = false;
      for (;;) {
        const wanted = k.next.splice(0);        // the one that is playing goes first
        const [song] = await query<{ id: string; film: string }>(`select id, ${FILM} as film from songs s where ${UNKNOWN} order by id = any($1::uuid[]) desc, added_at desc, id limit 1`, [wanted]);
        if (!song) break;
        k.next.push(...wanted.filter((id) => id !== song.id));
        await study(song.id, song.film);
      }
    } while (k.again);
  } catch (e) {
    console.error("studying videos stopped:", e);
  } finally {
    k.running = false;
  }
}

async function study(id: string, film: string) {
  const video = await videoOf(id);
  let cells: Buffer | null = null;
  try {
    if (!video) throw new Error("it is gone");
    const { stdout } = await run(...calmly(process.execPath, [WATCH, video.file]), { maxBuffer: 64e6, timeout: 30 * 60_000, encoding: "buffer" });
    cells = await squeeze(stdout);
  } catch (e) {
    console.warn(`the video of ${id} could not be studied:`, (e as Error).message.slice(0, 300));      // not tried again until its file or this code changes
  }
  await query(`insert into studies (song_id, version, film, cells) select id, $2, $3, $4 from songs where id = $1
     on conflict (song_id) do update set version = $2, film = $3, cells = $4, made_at = now()`, [id, STUDY, film, cells]);
}

/** What was found in a song's video, gzipped; "waiting" while it is still to come; null when there is nothing. */
export async function studyFor(id: string): Promise<Buffer | "waiting" | null> {
  const [song] = await query<{ cells: Buffer | null; known: boolean; film: string | null }>(
    `select t.cells, t.song_id is not null as known, ${FILM} as film from songs s left join studies t on t.song_id = s.id and t.version >= ${STUDY} and t.film = ${FILM}
      where s.id = $1 and not s.missing and s.problem is null`, [id]);
  if (!song?.film) return null;
  if (song.known) return song.cells;
  if (!ADMIN) return null;                       // a listener never starts work (D13)
  const k = kept();
  if (!k.next.includes(id)) k.next.push(id);
  void studyVideos();
  return "waiting";
}
