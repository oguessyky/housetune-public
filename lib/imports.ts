import { query } from "./db.ts";
import type { VideoState } from "./links.ts";
import { kept } from "./links.ts";
import { PAGE, cut } from "./paging.ts";
import { sizeOf } from "./film-size.ts";
import { syncOf, type Sync } from "./preparing.ts";
import type { Root } from "./folders.ts";
import { COLUMNS, matching, type Song } from "./songs.ts";
import { sourceOf, typeOf, type Source } from "./source.ts";
import { atWork, HEARD } from "./words.ts";

export type Imported = Song & { source: Source; type: string; added: string; /** How far its lyrics are. */ sync: Sync; /** How large its video is, and whether that is played smaller. */ film: { size: string; as: "small" | "waiting" | "failed" | null } | null;
  /** The link it came from, and how far its video is. */ link: { id: string; video: VideoState; problem: string | null } | null };
type Sized = { wide: number | null; high: number | null; small: boolean; held: boolean; failed: boolean };
const filmOf = (is: Sized | null): Imported["film"] => { const size = is && sizeOf(is.wide, is.high); return size ? { size, as: is.small ? "small" : !is.held ? null : is.failed ? "failed" : "waiting" } : null; };
const LINK = "exists (select from links k where k.song_id = songs.id", FROM: Record<Source, string> = {
  youtube: `${LINK} and not k.music)`, music: `${LINK} and k.music)`,
  device: `root = 'added' and not ${LINK})`, folder: `root = 'music' and not ${LINK})`,
};
const THERE = "not missing and problem is null", UNSYNCED = `(listen or not ${HEARD})`;

/** What was brought in, newest first, a page at a time: all of it, or from one source, or those whose lyrics are not synced, or what a search finds. How much there is stands on the first page only. */
export async function imports(from: Source | "unsynced" | null, after: string | null = null, many = PAGE, search = "") {
  const now = atWork(), only = from === "unsynced" ? (now ? UNSYNCED : "false") : from && FROM[from];
  const values: unknown[] = [], there = [THERE, ...matching(search, values)].join(" and "), asked = after ? [...values, after] : values;
  const rows = await query<Song & { root: Root; path: string; linked: boolean; music: boolean; added: string; listen: boolean; heard: boolean; link_id: string | null; film: VideoState; film_problem: string | null; filmed: boolean; sized: Sized | null }>(
    `select ${COLUMNS}, root, path, added_at as added, listen, ${HEARD} as heard, ${LINK}) as linked, ${LINK} and k.music) as music, songs.video as filmed, tied.*, (select json_build_object('wide', f.wide, 'high', f.high, 'small', f.small, 'held', f.held, 'failed', f.failed) from films f where f.song_id = songs.id) as sized
       from songs left join lateral (select l.video_id as link_id, l.video_problem as film_problem,
            case when l.music then null when l.video_sound then 'here' when l.video_problem is not null then 'failed' when l.video_wanted or l.video_file is not null then 'waiting' else 'none' end as film
          from links l where l.song_id = songs.id limit 1) tied on true
      where ${there} ${only ? `and ${only}` : ""} ${after ? `and (added_at, id) < (select added_at, id from songs where id = $${values.length + 1})` : ""} order by added_at desc, id desc limit ${many + 1}`, asked);
  const page = cut(rows, many, (r) => r.id), working = kept().working;
  const [counts] = after ? [null] : await query<Record<Source, number> & { unsynced: number }>(
    `select ${Object.entries(FROM).map(([name, is]) => `(count(*) filter (where ${is}))::int as ${name}`).join(", ")}, (count(*) filter (where ${UNSYNCED}))::int as unsynced from songs where ${there}`, values), { unsynced = 0, ...sources } = counts ?? {};
  return { next: page.next, ...(counts && { counts: sources, unsynced: now ? unsynced : 0 }), songs: page.rows.map(({ root, path, linked, music, link_id, film, film_problem, listen, heard, filmed, sized, ...song }): Imported => ({ ...song, sync: syncOf({ on: !!now, working: !!now?.includes(song.id), listen, heard }), source: sourceOf({ root, path, linked, music }), type: typeOf(path, filmed), film: filmOf(sized),
    link: link_id ? { id: link_id, video: film === "waiting" && working === link_id ? "working" : film, problem: film === "failed" ? film_problem : null } : null })) };
}
