import path from "node:path";
import { query } from "./db.ts";
import { ROOTS, VIDEOS, convertedFile, smallFilm, type Root } from "./folders.ts";
import { mimeOf, videoMimeOf } from "./formats.ts";
import { PAGE, cut } from "./paging.ts";
import { asSounds } from "./sounds.ts";

export type Song = { id: string; title: string; artist: string; album: string; duration: number | null; cover: boolean; video: boolean };
export type Sort = "artist" | "newest";

const ORDER: Record<Sort, { by: string; row: string; past: string }> = {
  artist: { by: "lower(artist), lower(album), track, lower(title), id", row: "lower(artist), lower(album), track, lower(title), id", past: ">" },
  newest: { by: "added_at desc, id desc", row: "added_at, id", past: "<" },
};
/** Of the table `songs`, by that name. */
export const COLUMNS = "songs.id, title, artist, album, duration, cover_type is not null as cover, "
  // a video that is too large has none until its smaller copy is there; one in the admin's own files that nobody looked at yet may be (D159)
  + "(video or exists (select from links l where l.song_id = songs.id and l.video_sound and not l.music)) and not coalesce((select f.held from films f where f.song_id = songs.id), songs.video) as video";
/** What stands as the problem of a song that was taken out (D114): so nothing shows or plays it, until it is put back. */
export const REMOVED = "removed";
export const isId = (id: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id);

/** What a search asks of a table of songs: each word as it is written, or as it sounds. */
export function matching(search: string, values: unknown[]): string[] {
  return search.trim().split(/\s+/).filter(Boolean).slice(0, 8).map((word) => {
    values.push(`%${word.replace(/[\\%_]/g, "\\$&")}%`);
    const plain = `search like lower($${values.length})`, sounds = asSounds(word);
    if (sounds) values.push(`%${sounds}%`);
    return sounds ? `(${plain} or readings like $${values.length})` : plain;
  });
}
export async function listSongs(search: string, after: string | null, sort: Sort = "artist", many = PAGE) {
  const { by, row, past } = ORDER[sort], values: unknown[] = [], where = ["not missing", "problem is null", ...matching(search, values)];
  if (after) {
    values.push(after);
    where.push(`(${row}) ${past} (select ${row} from songs where id = $${values.length})`);
  }
  const songs = await query<Song>(
    `select ${COLUMNS} from songs where ${where.join(" and ")} order by ${by} limit ${many + 1}`, values), { rows, next } = cut(songs, many, (s) => s.id);
  return { songs: rows, next };
}

export async function getSong(id: string) {
  return (await query<Song>(`select ${COLUMNS} from songs where id = $1 and not missing and problem is null`, [id]))[0];
}

export async function anySongs(not: string[], n: number) {
  return query<Song>(`select ${COLUMNS} from songs where not missing and problem is null
     order by id = any($1::uuid[]), random() limit $2`, [not, n]);
}

export const someSongs = (ids: string[]) =>
  query<Song>(`select ${COLUMNS} from songs where id = any($1::uuid[]) and not missing and problem is null`, [ids]);

/** The picture that goes with a song: the video it came from, or one fetched for it. */
export async function videoOf(id: string) {
  const [song] = await query<{ root: Root; path: string; video: boolean; video_file: string | null }>(
    `select s.root, s.path, s.video, l.video_file from songs s left join links l on l.song_id = s.id and l.video_sound and not l.music
      where s.id = $1 and not s.missing and s.problem is null limit 1`, [id]);
  if (!song?.video && !song?.video_file) return undefined;
  return { file: song.video ? path.join(/*turbopackIgnore: true*/ ROOTS[song.root], song.path) : path.join(/*turbopackIgnore: true*/ VIDEOS, song.video_file!),
    mime: videoMimeOf(song.video ? song.path : song.video_file!) };
}

/** That video as it is played: its smaller copy where there is one, and nothing while that is still to be made (D159). */
export async function playedVideoOf(id: string) {
  const video = await videoOf(id), [film] = await query<{ small: boolean; held: boolean }>("select coalesce(f.small, false) as small, coalesce(f.held, s.video) as held from songs s left join films f on f.song_id = s.id where s.id = $1", [id]);
  return !video || film?.held ? undefined : film?.small ? { file: smallFilm(id), mime: "video/mp4" } : video;
}

type Stored = { root: Root; path: string; converted: boolean; cover_type: string | null };

export async function storedSong(id: string) {
  const [song] = await query<Stored>(
    "select root, path, converted, cover_type from songs where id = $1 and not missing and problem is null", [id]);
  return song && {
    file: song.converted ? convertedFile(id) : path.join(/*turbopackIgnore: true*/ ROOTS[song.root], song.path),
    mime: song.converted ? "audio/mpeg" : mimeOf(song.path),
    coverType: song.cover_type,
  };
}
