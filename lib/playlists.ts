import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { query } from "./db.ts";
import { partOf } from "./artists.ts";
import { PLAYLISTS } from "./folders.ts";
import { ADMIN } from "./side.ts";
import { COLUMNS, isId, type Song } from "./songs.ts";

export type Playlist = { id: string; name: string; songs: number; length: number; covers: string[] };
type Saved = { id: string; name: string; made: string; songs: string[] };
const holder = globalThis as typeof globalThis & { housetunePlaylists?: { restored?: Promise<void>; writing: Promise<void> } };
const kept = () => (holder.housetunePlaylists ??= { writing: Promise.resolve() });

// A playlist holds where its songs' files are and not the songs' numbers in the database, so it is
// whole again when the database is lost, and keeps the place of a song whose file is away for a while.
const PRESENT = "join songs on songs.root = p.root and songs.path = p.path and not songs.missing and songs.problem is null";

function restored(): Promise<void> {
  if (!ADMIN) return Promise.resolve();
  const k = kept();
  return (k.restored ??= restore().catch((e) => { k.restored = undefined; throw e; }));
}

async function restore() {
  const [{ any }] = await query<{ any: boolean }>("select exists (select from playlists) as any");
  if (any) return;
  const text = await readFile(PLAYLISTS, "utf8").catch((e) => { if (e.code === "ENOENT") return null; throw e; });
  if (text === null) return;
  let lists: Saved[];
  try {
    const file = JSON.parse(text);
    if (file?.housetune !== "playlists" || !Array.isArray(file.playlists)) throw new Error("not a playlists file");
    lists = file.playlists.filter((l: Saved) => isId(l?.id) && typeof l.name === "string" && Array.isArray(l.songs));
  } catch (e) {
    await rename(PLAYLISTS, PLAYLISTS.replace(/\.json$/, `.damaged-${Date.now()}.json`));      // someone may be able to mend it
    console.error("the copy of the playlists could not be read:", (e as Error).message);
    return;
  }
  for (const { id, name, made, songs } of lists) {
    await query("insert into playlists (id, name, made_at) values ($1, $2, $3) on conflict do nothing", [id, name.slice(0, 100), Number.isNaN(Date.parse(made)) ? new Date() : made]);
    const files = songs.map((s) => /^(music|added)\/(.+)$/s.exec(s)).filter((m) => m !== null);
    await query(`insert into playlist_songs (playlist_id, root, path, position) select $1, * from unnest($2::text[], $3::text[], $4::int[]) on conflict do nothing`,
      [id, files.map((m) => m[1]), files.map((m) => m[2]), files.map((_, i) => i)]);
  }
}

/** Keeps a copy beside the songs after every change, whole or not at all. */
function copyToDisk(): Promise<void> {
  const k = kept();
  k.writing = k.writing.catch(() => {}).then(async () => {
    const playlists = await query<Saved>(
      `select l.id, l.name, l.made_at as made, coalesce(array_agg(p.root || '/' || p.path order by p.position) filter (where p.path is not null), '{}') as songs
         from playlists l left join playlist_songs p on p.playlist_id = l.id group by l.id order by l.made_at, l.id`);
    await mkdir(path.dirname(PLAYLISTS), { recursive: true });
    await writeFile(`${PLAYLISTS}.part`, `${JSON.stringify({ housetune: "playlists", version: 1, playlists }, null, 2)}\n`);
    await rename(`${PLAYLISTS}.part`, PLAYLISTS);
  });
  k.writing.catch((e) => console.error("the copy of the playlists could not be written:", e));
  return k.writing;
}

export async function listPlaylists(): Promise<Playlist[]> {
  await restored();
  return query<Playlist>(
    `select l.id, l.name, count(s.id)::int as songs, coalesce(sum(s.duration), 0)::float as length,
            coalesce((array_agg(s.id order by s.position) filter (where s.cover_type is not null))[1:4], '{}') as covers
       from playlists l left join lateral (select songs.id, songs.duration, songs.cover_type, p.position from playlist_songs p ${PRESENT} where p.playlist_id = l.id) s on true
      group by l.id order by lower(l.name), l.id`);
}

export async function getPlaylist(id: string, from: number | null = null) {
  await restored();
  const [list] = await query<{ id: string; name: string }>("select id, name from playlists where id = $1", [id]);
  if (!list) return null;
  const [all] = await query<{ songs: number; length: number }>(`select count(*)::int as songs, coalesce(sum(duration), 0)::float8 as length from playlist_songs p ${PRESENT} where p.playlist_id = $1`, [id]);
  return { ...list, ...await partOf(from, all, (limit) => query<Song>(`select ${COLUMNS} from playlist_songs p ${PRESENT} where p.playlist_id = $1 order by p.position, songs.id ${limit}`, [id])) };
}

export async function makePlaylist(name: string, songs: string[]): Promise<{ id: string; name: string }> {
  await restored();
  const id = randomUUID();
  await query("insert into playlists (id, name) values ($1, $2)", [id, name]);
  if (songs.length) await put(id, songs);
  await copyToDisk();
  return { id, name };
}

const put = (id: string, songs: string[]) => query(
  `insert into playlist_songs (playlist_id, root, path, position)
   select l.id, s.root, s.path, coalesce((select max(position) + 1 from playlist_songs where playlist_id = l.id), 0) + a.n
     from playlists l, unnest($2::uuid[]) with ordinality as a (song, n) join songs s on s.id = a.song where l.id = $1
   on conflict do nothing returning 1`, [id, songs]);

/** Adds songs at the end. One that is in it already stays where it is. */
export async function addToPlaylist(id: string, songs: string[]): Promise<number | null> {
  await restored();
  if (!(await query("select from playlists where id = $1", [id])).length) return null;
  const added = (await put(id, songs)).length;
  if (added) await copyToDisk();
  return added;
}

export async function takeFromPlaylist(id: string, song: string): Promise<void> {
  await restored();
  await query("delete from playlist_songs p using songs s where p.playlist_id = $1 and s.id = $2 and p.root = s.root and p.path = s.path", [id, song]);
  await copyToDisk();
}

/** Songs that are deleted for good have no place in any of them, nor has another file that gets the same name. */
export async function takeFromAll(songs: string[]): Promise<void> {
  await restored();
  if ((await query("delete from playlist_songs p using songs s where s.id = any($1) and p.root = s.root and p.path = s.path returning 1", [songs])).length) await copyToDisk();
}

export async function changePlaylist(id: string, name: string | null, order: string[] | null): Promise<boolean> {
  await restored();
  const found = await query("update playlists set name = coalesce($2, name) where id = $1 returning 1", [id, name]);
  if (!found.length) return false;
  if (order) await query(`update playlist_songs p set position = a.n from unnest($2::uuid[]) with ordinality as a (song, n) join songs s on s.id = a.song
     where p.playlist_id = $1 and p.root = s.root and p.path = s.path`, [id, order]);
  await copyToDisk();
  return true;
}

export async function removePlaylist(id: string): Promise<boolean> {
  await restored();
  const gone = await query("delete from playlists where id = $1 returning 1", [id]);
  if (gone.length) await copyToDisk();
  return gone.length > 0;
}

export const nameIn = (value: unknown) => (typeof value === "string" ? value.replaceAll("\u0000", "").trim().slice(0, 100) || null : null);
export const idsIn = (value: unknown) => (Array.isArray(value) ? value.filter((v): v is string => typeof v === "string" && isId(v)).slice(0, 10_000) : []);
