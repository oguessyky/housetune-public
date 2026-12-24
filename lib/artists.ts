import { query } from "./db.ts";
import { PAGE, cut } from "./paging.ts";
import { COLUMNS, type Song } from "./songs.ts";

export type Artist = { name: string; songs: number; albums: number; cover: string | null };
const HERE = "not missing and problem is null";

/** Everyone who is named on a song, also when it names several, a page at a time. `cover` is a song that has one. */
export async function listArtists(find = "", after: string | null = null, many = PAGE) {
  const like = find.trim() ? `%${find.trim().replace(/[\\%_]/g, "\\$&")}%` : null, page = cut(await query<Artist>(
  `select who as name, count(*)::int as songs, count(distinct nullif(album, ''))::int as albums,
          (array_agg(id order by added_at desc) filter (where cover_type is not null))[1] as cover
     from songs, unnest(credits) as who where ${HERE} and who <> '' and ($1::text is null or lower(who) like lower($1)) and ($2::text is null or (lower(who), who) > (lower($2), $2))
      group by who order by lower(who), who limit ${many + 1}`, [like, after]), many, (a) => a.name);
  return { artists: page.rows, next: page.next };
}

const MANY = 100;
/** What a list of songs holds, and a part of it: from that song on, or all of it. */
export const partOf = async (from: number | null, all: { songs: number; length: number }, get: (limit: string) => Promise<Song[]>) => {
  const songs = await get(from === null ? "limit 10000" : `offset ${from} limit ${MANY}`);
  return { songs, count: all.songs, length: all.length, next: from !== null && from + songs.length < all.songs && songs.length ? from + songs.length : null };
};
/** Where a list goes on: a number, or null for all of it at once. */
export const fromIn = (asked: string | null) => (asked !== null && /^\d{1,6}$/.test(asked) ? Number(asked) : null);

/** An artist's songs, by album; the ones without an album last. */
export const songsOf = async (name: string, from: number | null = null) => partOf(from,
  (await query<{ songs: number; length: number }>(`select count(*)::int as songs, coalesce(sum(duration), 0)::float8 as length from songs where credits @> array[$1] and ${HERE}`, [name]))[0], (limit) => query<Song>(
  `select ${COLUMNS} from songs where credits @> array[$1] and ${HERE} order by album = '', lower(album), track, lower(title), id ${limit}`, [name]));
