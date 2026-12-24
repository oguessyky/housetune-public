import { promisify } from "node:util";
import { gunzip } from "node:zlib";
import { query } from "./db.ts";
import { ADMIN } from "./side.ts";
import { unpack } from "./rhythm.ts";
import { COLUMNS, type Song } from "./songs.ts";
import { Taste, chooseNext, likedOf, type Facts, type Play } from "./taste.ts";

// What each person played, and the songs chosen for them by it (D58). It stays in this Housetune's own database.

const MOST_PLAYS = 3000, MOST_SONGS = 3000, KEEP = 5 * 60_000;
type Known = { taste: Taste; songs: string[]; plays: number; at: number; upTo: string };
const holder = globalThis as typeof globalThis & { housetuneTastes?: Map<string, Known> };
const tastes = () => (holder.housetuneTastes ??= new Map());

export async function addPlay(who: string, song: string, heard: number): Promise<boolean> {
  return (await query("insert into plays (who, song_id, heard) select $1, id, $3 from songs where id = $2 returning 1", [who, song, heard])).length > 0;
}
export async function forgetPlays(who: string): Promise<void> {
  await query("delete from plays where who = $1", [who]);
  tastes().delete(who);
}

/** How songs sound, as five numbers, worked out once from the rhythm that was learned. */
async function sounds(): Promise<void> {
  if (!ADMIN) return;
  for (const { song_id, map } of await query<{ song_id: string; map: Buffer }>("select song_id, map from rhythms where sound is null and map is not null limit 300")) {
    const r = unpack((await promisify(gunzip)(map)).toString()), mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / Math.max(1, v.length);
    const sound = [(r.tempo - 60) / 120, mean(r.levels.low), mean(r.levels.mid), mean(r.levels.high), r.width * 2].map((v) => Math.min(1, Math.max(0, v || 0)));
    await query("update rhythms set sound = $2 where song_id = $1", [song_id, sound]);
  }
}

async function tasteOf(who: string): Promise<Known> {
  const all = tastes(), had = all.get(who), [{ last, n }] = await query<{ last: string | null; n: number }>("select max(id)::text as last, count(*)::int as n from plays where who = $1", [who]);
  if (had && had.upTo === `${last} ${n}` && Date.now() - had.at < KEEP) return had;
  await sounds();
  const songs = await query<Facts & { id: string }>(
    `select s.id, s.credits as artists, (select language from heard h where h.song_id = s.id and h.by = 'ears') as language, r.sound,
            coalesce((select array_agg(p.playlist_id::text) from playlist_songs p where p.root = s.root and p.path = s.path), '{}') as lists
       from songs s left join rhythms r on r.song_id = s.id where not s.missing and s.problem is null
      order by exists (select from plays p where p.song_id = s.id and p.who = $1) desc, random() limit ${MOST_SONGS}`, [who]);
  const plays = await query<{ song: string; at: Date; heard: number; duration: number | null }>(
    `select * from (select p.id, p.song_id as song, p.at, p.heard, s.duration from plays p join songs s on s.id = p.song_id where p.who = $1 order by p.id desc limit ${MOST_PLAYS}) x order by id`, [who]);
  const taste = new Taste(new Map(songs.map((s) => [s.id, s])));
  taste.learn(plays.map((p): Play => ({ song: p.song, at: p.at.getTime(), liked: likedOf(p.heard, p.duration ?? 200) })));
  const known = { taste, songs: songs.map((s) => s.id), plays: n, at: Date.now(), upTo: `${last} ${n}` };
  all.delete(who); all.set(who, known);
  if (all.size > 50) all.delete(all.keys().next().value!);
  return known;
}

/** Songs to go on with, for whoever asks, after the one they hear now. */
export async function nextSongs(who: string, after: string | null, not: string[], n: number): Promise<Song[]> {
  const { taste, songs } = await tasteOf(who), ids = chooseNext(taste, songs, { after, not, n, now: Date.now() });
  const found = new Map((await query<Song>(`select ${COLUMNS} from songs where id = any($1::uuid[]) and not missing and problem is null`, [ids])).map((s) => [s.id, s]));
  return ids.flatMap((id) => found.get(id) ?? []);
}
export async function knownOf(who: string) { const { taste, plays } = await tasteOf(who); return { plays, likes: taste.favourites(3) }; }
