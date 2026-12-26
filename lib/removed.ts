import { rm } from "node:fs/promises";
import path from "node:path";
import { query } from "./db.ts";
import { ROOTS, VIDEOS, convertedFile, coverFile, partFile, smallCover, smallFilm, type Root } from "./folders.ts";
import { importWanted } from "./importer.ts";
import { forgetLinksOf, tieLinks } from "./links.ts";
import { takeFromAll } from "./playlists.ts";
import { COLUMNS, REMOVED, type Song } from "./songs.ts";
import { sourceOf, typeOf, type Source } from "./source.ts";
import { twinsIn } from "./twins.ts";

// Taking a song out hides it everywhere and changes no file, so it can be put back as it was, with its place in the playlists.
// Files are deleted for good only when that is asked for, and only the ones in Housetune's own folder: the music folder is only read (D20).

export type Gone = Song & { /** Its file is Housetune's own, so it can be deleted. */ own: boolean; size: number };
export type Twin = Song & { source: Source; type: string; lists: number };

export const removeSong = async (id: string) => (await query("update songs set problem = $2 where id = $1 and not missing and problem is null returning 1", [id, REMOVED])).length > 0;

export const removedSongs = async (): Promise<Gone[]> => (await query<Song & { root: Root; size: string }>(
  `select ${COLUMNS}, root, size from songs where problem = $1 and not missing order by lower(artist), lower(title), id`, [REMOVED])).map(({ root, size, ...song }) => ({ ...song, own: root === "added", size: Number(size) }));

export async function putBack(ids: string[]): Promise<void> {
  await query("update songs set problem = null where id = any($1) and problem = $2", [ids, REMOVED]);
  await tieLinks();
  void importWanted();
}

/** Deletes the removed songs' own files, and all that was made from them. `ids` are the ones that were on the screen. This cannot be undone. */
export async function deleteForGood(ids: string[]): Promise<number> {
  const songs = await query<{ id: string; path: string; video: string | null }>(
    `select s.id, s.path, (select l.video_file from links l where l.song_id = s.id and l.video_file is not null limit 1) as video
       from songs s where s.id = any($1) and s.problem = $2 and s.root = 'added'`, [ids, REMOVED]);
  if (!songs.length) return 0;
  for (const { id, path: file, video } of songs) {
    await rm(path.join(/*turbopackIgnore: true*/ ROOTS.added, file), { force: true });      // first, so that a file that cannot be deleted keeps its song in the list
    const made = [convertedFile(id), coverFile(id), smallCover(id), smallFilm(id), partFile(id, "band"), partFile(id, "voice"), ...(video ? [path.join(/*turbopackIgnore: true*/ VIDEOS, video)] : [])];
    await Promise.all(made.map((f) => rm(f, { force: true })));
  }
  const gone = songs.map((s) => s.id);
  await takeFromAll(gone); await forgetLinksOf(gone);
  await query("delete from shares h using songs s where s.id = any($1) and h.root = s.root and h.path = s.path", [gone]);
  await query("delete from songs where id = any($1)", [gone]);
  return songs.length;
}

// ---- songs that are there twice
const MOST_SHOWN = 50;
export async function twins(): Promise<{ groups: Twin[][]; more: number }> {
  const [songs, apart] = await Promise.all([
    query<{ id: string; title: string; artist: string; duration: number | null }>("select id, title, artist, duration from songs where not missing and problem is null order by added_at, id"),
    query<{ one: string; other: string }>("select one, other from apart")]);
  const found = twinsIn(songs, apart.map((a) => [a.one, a.other])), shown = found.slice(0, MOST_SHOWN), LINK = "exists (select from links k where k.song_id = songs.id";
  const rows = shown.length ? await query<Song & { root: Root; path: string; linked: boolean; music: boolean; filmed: boolean; lists: number }>(
    `select ${COLUMNS}, root, path, ${LINK}) as linked, ${LINK} and k.music) as music, songs.video as filmed,
            (select count(*)::int from playlist_songs p where p.root = songs.root and p.path = songs.path) as lists from songs where id = any($1)`, [shown.flat().map((s) => s.id)]) : [];
  const known = new Map(rows.map(({ root, path, linked, music, filmed, ...song }): [string, Twin] => [song.id, { ...song, source: sourceOf({ root, path, linked, music }), type: typeOf(path, filmed) }]));
  return { groups: shown.map((g) => g.flatMap((s) => known.get(s.id) ?? [])), more: found.length - shown.length };
}
/** Someone looked, and they are different songs. */
export const notTwins = (ids: string[]) => query(`insert into apart (one, other) select a.id, b.id from songs a join songs b on a.id < b.id where a.id = any($1) and b.id = any($1) on conflict do nothing`, [ids]);
