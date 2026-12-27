import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";
import { gzip } from "node:zlib";
import { calmly } from "./calm.ts";
import { query } from "./db.ts";
import { VERSION } from "./rhythm.ts";
import { ADMIN } from "./side.ts";
import { storedSong } from "./songs.ts";
import { studyVideos } from "./studies.ts";

const run = promisify(execFile), squeeze = promisify(gzip);
const LISTEN = path.join(/*turbopackIgnore: true*/ process.env.HOUSETUNE_TOOLS ?? path.join(/*turbopackIgnore: true*/ process.cwd(), "lib"), "listen.ts");
type Kept = { running: boolean; again: boolean; next: string[] };
const holder = globalThis as typeof globalThis & { housetuneRhythms?: Kept };
const kept = (): Kept => (holder.housetuneRhythms ??= { running: false, again: false, next: [] });

const UNKNOWN = `not s.missing and s.problem is null and not exists (select from rhythms r where r.song_id = s.id and r.version >= ${VERSION})`;

/** Learns every song that is not known yet, one at a time and out of the way of everything else. */
export async function learnRhythms(): Promise<void> {
  const k = kept();
  if (k.running) { k.again = true; return; }
  k.running = true;
  try {
    do {
      k.again = false;
      for (;;) {
        const wanted = k.next.splice(0);        // a song someone is playing goes first
        const [song] = await query<{ id: string }>(
          `select id from songs s where ${UNKNOWN} order by id = any($1::uuid[]) desc, added_at desc, id limit 1`, [wanted]);
        if (!song) break;
        k.next.push(...wanted.filter((id) => id !== song.id));
        await learn(song.id);
      }
    } while (k.again);
  } catch (e) {
    console.error("learning rhythms stopped:", e);
  } finally {
    k.running = false;
  }
  void studyVideos();      // what is seen comes after what is heard
}

async function learn(id: string) {
  const song = await storedSong(id);
  if (!song) return;
  let map: Buffer | null = null, problem: string | null = null;
  try {
    const { stdout } = await run(...calmly(process.execPath, [LISTEN, song.file]), { maxBuffer: 64e6, timeout: 10 * 60_000 });
    map = await squeeze(stdout);
  } catch (e) {
    console.warn(`the rhythm of ${id} could not be learned:`, (e as Error).message.slice(0, 300));
    problem = "it could not be read";              // not tried again until its file or this code changes
  }
  // the song may have been removed, or its file replaced, while it was listened to
  await query(`insert into rhythms (song_id, version, map, problem) select id, $2, $3, $4 from songs where id = $1
     on conflict (song_id) do update set version = $2, map = $3, problem = $4, made_at = now()`, [id, VERSION, map, problem]);
}

/** The learned rhythm, gzipped; "waiting" while it is still to come; null when there will be none. */
export async function rhythmOf(id: string): Promise<Buffer | "waiting" | null> {
  const [song] = await query<{ map: Buffer | null; known: boolean }>(
    `select r.map, r.song_id is not null as known from songs s left join rhythms r on r.song_id = s.id and r.version >= ${VERSION}
      where s.id = $1 and not s.missing and s.problem is null`, [id]);
  if (!song) return null;
  if (song.known) return song.map;
  if (!ADMIN) return null;                       // a listener never starts work (D13)
  const k = kept();
  if (!k.next.includes(id)) k.next.push(id);
  void learnRhythms();
  return "waiting";
}

export async function toLearn(): Promise<number> {
  return (await query<{ n: number }>(`select count(*)::int as n from songs s where ${UNKNOWN}`))[0].n;
}
