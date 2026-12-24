import { query } from "./db.ts";
import type { VideoState } from "./links.ts";
import { kept } from "./links.ts";
import { PAGE, cut } from "./paging.ts";
import type { Root } from "./folders.ts";
import { COLUMNS, matching, type Song } from "./songs.ts";
import { sourceOf, typeOf, type Source } from "./source.ts";

export type Imported = Song & { source: Source; type: string; added: string;
  /** The link it came from, and how far its video is. */ link: { id: string; video: VideoState; problem: string | null } | null };
const LINK = "exists (select from links k where k.song_id = songs.id", FROM: Record<Source, string> = {
  youtube: `${LINK} and not k.music)`, music: `${LINK} and k.music)`,
  device: `root = 'added' and not ${LINK})`, folder: `root = 'music' and not ${LINK})`,
};
const THERE = "not missing and problem is null";

/** What was brought in, newest first, a page at a time: all of it, or from one source, or what a search finds. How much there is stands on the first page only. */
export async function imports(from: Source | null, after: string | null = null, many = PAGE, search = "") {
  const values: unknown[] = [], there = [THERE, ...matching(search, values)].join(" and "), asked = after ? [...values, after] : values;
  const rows = await query<Song & { root: Root; path: string; linked: boolean; music: boolean; added: string; link_id: string | null; film: VideoState; film_problem: string | null }>(
    `select ${COLUMNS}, root, path, added_at as added, ${LINK}) as linked, ${LINK} and k.music) as music, tied.*
       from songs left join lateral (select l.video_id as link_id, l.video_problem as film_problem,
            case when l.music then null when l.video_sound then 'here' when l.video_problem is not null then 'failed' when l.video_wanted or l.video_file is not null then 'waiting' else 'none' end as film
          from links l where l.song_id = songs.id limit 1) tied on true
      where ${there} ${from ? `and ${FROM[from]}` : ""} ${after ? `and (added_at, id) < (select added_at, id from songs where id = $${values.length + 1})` : ""} order by added_at desc, id desc limit ${many + 1}`, asked);
  const page = cut(rows, many, (r) => r.id), working = kept().working;
  const [counts] = after ? [null] : await query<Record<Source, number>>(
    `select ${Object.entries(FROM).map(([name, is]) => `(count(*) filter (where ${is}))::int as ${name}`).join(", ")} from songs where ${there}`, values);
  return { next: page.next, ...(counts && { counts }), songs: page.rows.map(({ root, path, linked, music, link_id, film, film_problem, ...song }): Imported => ({ ...song, source: sourceOf({ root, path, linked, music }), type: typeOf(path, song.video),
    link: link_id ? { id: link_id, video: film === "waiting" && working === link_id ? "working" : film, problem: film === "failed" ? film_problem : null } : null })) };
}
