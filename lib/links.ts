import { readFile, readdir, rename, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { query } from "./db.ts";
import { BACKUP, IMPORTS, VIDEOS } from "./folders.ts";
import { MOST, cut } from "./paging.ts";
import { typeOf } from "./source.ts";
import { REMOVED } from "./songs.ts";
import { idInName, linkOf, linksIn, lookUp, readBackup, writeBackup, type SavedLink } from "./youtube.ts";

export type LinkState = "saved" | "waiting" | "working" | "here" | "failed";
/** "none" for a link whose song is here without a picture; null while there is no song to put one behind. */
export type VideoState = "none" | "waiting" | "working" | "here" | "failed" | null;
export type Link = { video: VideoState; id: string; url: string; title: string | null; author: string | null; state: LinkState; problem: string | null; looking: boolean; music: boolean; type: string | null; song: string | null };

/** However it is asked for, no more than this is downloaded in 24 hours. */
export const MOST_A_DAY = Math.max(1, Number(process.env.HOUSETUNE_DOWNLOADS_A_DAY) || 200);
type Kept = { full: boolean; restored?: Promise<void>; writing: Promise<void>; looking: boolean; working: string | null; notice: string | null };
const holder = globalThis as typeof globalThis & { housetuneLinks?: Kept };
export const kept = (): Kept => (holder.housetuneLinks ??= { writing: Promise.resolve(), full: false, looking: false, working: null, notice: null });

const here = "s.id is not null and not s.missing and s.problem is null";
/** The link of a song that was taken out stays, for when it is put back, and is not one that waits to be imported. */
const wanted = `s.problem is distinct from '${REMOVED}'`;

/** Before anything else touches the links: an empty database is filled from the copy on disk. */
export function restored(): Promise<void> {
  const k = kept();
  return (k.restored ??= restore().catch((e) => { k.restored = undefined; throw e; }));
}

async function restore() {
  const [{ any }] = await query<{ any: boolean }>("select exists (select from links) as any");
  if (any) return;
  const text = await readFile(BACKUP, "utf8").catch((e) => { if (e.code === "ENOENT") return null; throw e; });
  if (text === null) return;
  try {
    await insert(readBackup(text));
  } catch (e) {
    // never written over: someone may still be able to mend it
    const aside = BACKUP.replace(/\.json$/, `.damaged-${Date.now()}.json`);
    await rename(BACKUP, aside);
    kept().notice = `The saved copy of your links could not be read. It was kept as ${path.basename(aside)}.`;
    console.error("links backup could not be read:", (e as Error).message);
  }
}

async function insert(links: SavedLink[]): Promise<number> {
  const rows = await query(
    `insert into links (video_id, title, author, added_at, music)
     select * from unnest($1::text[], $2::text[], $3::text[], $4::timestamptz[], $5::boolean[])
     on conflict (video_id) do update set music = links.music or excluded.music, title = coalesce(links.title, excluded.title), author = coalesce(links.author, excluded.author)
     returning xmax = 0 as fresh`,
    [links.map((l) => l.id), links.map((l) => l.title), links.map((l) => l.author), links.map((l) => l.added), links.map((l) => !!l.music)]);
  return rows.filter((r) => r.fresh).length;
}

async function every(): Promise<SavedLink[]> {
  const rows = await query<{ video_id: string; title: string | null; author: string | null; added_at: Date; music: boolean }>(
    "select video_id, title, author, added_at, music from links order by added_at, video_id");
  return rows.map((r) => ({ id: r.video_id, title: r.title, author: r.author, music: r.music, added: r.added_at.toISOString() }));
}

export async function backupText(): Promise<string> {
  await restored();
  return writeBackup(await every());
}

/** Keeps a copy beside the songs after every change, whole or not at all. */
function copyToDisk(): Promise<void> {
  const k = kept();
  k.writing = k.writing.catch(() => {}).then(async () => {
    await mkdir(path.dirname(BACKUP), { recursive: true });
    await writeFile(`${BACKUP}.part`, writeBackup(await every()));
    await rename(`${BACKUP}.part`, BACKUP);
  });
  k.writing.catch((e) => console.error("the copy of the links could not be written:", e));
  return k.writing;
}

/** Links pasted as text, or a file made by the export. */
export async function addLinks(text: string) {
  await restored();
  let links: SavedLink[] = [], unknown: string[] = [];
  if (/^\uFEFF?\s*\{/.test(text)) links = readBackup(text);
  else {
    const found = linksIn(text), music = new Set(found.music), now = Date.now();
    unknown = found.unknown;
    links = found.ids.map((id, i) => ({ id, music: music.has(id), title: null, author: null, added: new Date(now + i).toISOString() }));   // keeps their order
  }
  links = [...new Map(links.map((l) => [l.id, l])).values()];
  const added = links.length ? await insert(links) : 0;
  if (links.length) await copyToDisk();
  void nameLinks();
  return { added, already: links.length - added, unknown, ids: links.map((l) => l.id) };
}

/** What a search asks of the links: each word in the title or the author, or the link itself. They have no readings, as songs do. */
export const named = (search: string, values: unknown[]): string[] => search.trim().split(/\s+/).filter(Boolean).slice(0, 8).map((word) => {
  values.push(`%${word.replace(/[\\%_]/g, "\\$&")}%`, linksIn(word).ids[0] ?? word);
  const n = values.length;
  return `(l.title ilike $${n - 1} or l.author ilike $${n - 1} or l.video_id = $${n})`;
});

/** `coming`: only those that are not in the music yet. `after`: the link the page before ended with. */
export async function listLinks({ coming = false, after = null as string | null, many = MOST, search = "" } = {}) {
  await restored();
  const k = kept(), values: unknown[] = [after], found = named(search, values);
  const rows = await query<{ video_id: string; title: string | null; author: string | null; nameless: boolean; music: boolean; problem: string | null; state: LinkState;
    video: VideoState; video_problem: string | null; path: string | null; film: boolean; song: string | null }>(
    `select l.video_id, l.title, l.author, l.nameless, l.music, l.problem, l.video_problem, s.path, s.id as song, l.video_sound and not l.music as film,
            case when l.music or not coalesce(${here}, false) then null when l.video_sound then 'here' when l.video_problem is not null then 'failed'
                 when l.video_wanted or l.video_file is not null then 'waiting' else 'none' end as video,
            case when ${here} then 'here' when l.wanted then 'waiting' when l.problem is not null then 'failed' else 'saved' end as state
       from links l left join songs s on s.id = l.song_id
      where ($1::text is null or (l.added_at, l.video_id) < (select added_at, video_id from links where video_id = $1)) and ${wanted} ${coming ? `and not coalesce(${here}, false)` : ""} ${found.map((f) => `and ${f}`).join(" ")}
      order by l.added_at desc, l.video_id desc limit ${many + 1}`, values);
  const page = cut(rows, many, (r) => r.video_id);
  const [counts] = await query<{ total: number; ready: number }>(
    `select count(*)::int as total, (count(*) filter (where not l.wanted and not coalesce(${here}, false)))::int as ready
       from links l left join songs s on s.id = l.song_id where ${wanted}`);
  const links = page.rows.map((r): Link => ({ id: r.video_id, url: linkOf(r.video_id, r.music), music: r.music, title: r.title, author: r.author,
    state: r.state === "waiting" && k.working === r.video_id ? "working" : r.state,
    video: r.video === "waiting" && k.working === r.video_id ? "working" : r.video,
    problem: r.state === "failed" ? r.problem : r.video === "failed" ? r.video_problem : null, looking: k.looking && !r.title && !r.nameless,
    type: r.state === "here" && r.path ? typeOf(r.path, r.film) : null, song: r.state === "here" ? r.song : null }));
  return { links, next: page.next, ...counts, notice: k.notice ?? (k.full ? `At most ${MOST_A_DAY} are fetched from YouTube in a day. The rest follows by itself.` : null) };
}

/** What is going on, for a page that waits for it: asked often, so it is small. It is another `mark` as soon as anything about the links changed. */
export async function linksNow() {
  await restored();
  const k = kept(), [n] = await query<{ total: number; here: number; films: number; waiting: number; failed: number; named: number; busy: boolean }>(
    `select count(*)::int as total, (count(*) filter (where ${here}))::int as here, (count(*) filter (where l.video_sound))::int as films,
            (count(*) filter (where l.wanted or (l.video_wanted and not l.video_sound and l.video_problem is null)))::int as waiting, (count(*) filter (where l.problem is not null or l.video_problem is not null))::int as failed,
            (count(*) filter (where l.title is not null or l.nameless))::int as named,
            coalesce(bool_or((l.wanted and not coalesce(${here}, false)) or (coalesce(${here}, false) and not l.music and not l.video_sound and l.video_problem is null and (l.video_wanted or l.video_file is not null))), false) as busy
       from links l left join songs s on s.id = l.song_id where ${wanted}`);
  return { mark: [n.total, n.here, n.films, n.waiting, n.failed, n.named, k.working ?? ""].join(" "), here: n.here + n.films, coming: n.total - n.here, busy: n.busy || !!k.working || k.looking };
}

/** Marks links for import: the ones named, or all that are not here yet. `sound` leaves their videos out. */
export async function wantLinks(ids: string[] | null, sound = false) {
  await restored();
  // one that was taken out and is asked for again has its file still, so it is only put back
  if (ids) await query("update songs set problem = null where problem = $2 and id in (select song_id from links where video_id = any($1))", [ids, REMOVED]);
  await query(`update links l set wanted = true, problem = null, sound_only = $2
     where ($1::text[] is null or l.video_id = any($1)) and not wanted
       and not exists (select from songs s where s.id = l.song_id and (${here} or ($1::text[] is null and not ${wanted})))`, [ids, sound]);
}

/** Marks songs that are here to have their video fetched too. A song from YouTube Music is sound only: it has none. */
export async function wantVideos(ids: string[]) {
  await restored();
  await query(`update links l set video_wanted = true, video_problem = null
     where l.video_id = any($1) and not l.music and not l.video_sound and (l.video_file is null or l.video_problem is not null)
       and exists (select from songs s where s.id = l.song_id and ${here})`, [ids]);
}

/** Forgets a link. One whose song is here stays: its file would only bring it back. */
export async function removeLink(id: string): Promise<boolean> {
  await restored();
  if (kept().working === id) return false;
  const gone = await query(`delete from links l where video_id = $1
     and not exists (select from songs s where s.id = l.song_id and ${here}) returning 1`, [id]);
  if (gone.length) await copyToDisk();
  return gone.length > 0;
}

/** Forgets the links of songs that are deleted for good, so that they are not fetched again. */
export async function forgetLinksOf(songs: string[]): Promise<void> {
  await restored();
  if ((await query("delete from links where song_id = any($1) returning 1", [songs])).length) await copyToDisk();
}

/** Finds the title and author of links that have none yet, and once for each whether it is sound only. */
export async function nameLinks(): Promise<void> {
  const k = kept();
  if (k.looking) return;
  k.looking = true;
  let named = 0;
  try {
    for (;;) {
      const rows = await query<{ video_id: string }>("select video_id from links where not asked or (title is null and not nameless) order by title is null desc, added_at limit 3");
      if (!rows.length) break;
      const answers = await Promise.all(rows.map(async ({ video_id }) => {
        const found = await lookUp(video_id);
        if (found === "gone") await query("update links set asked = true, nameless = title is null where video_id = $1", [video_id]);
        else if (found) await query("update links set asked = true, title = coalesce(title, $2), author = coalesce(author, $3), music = music or $4 where video_id = $1", [video_id, found.title, found.author, found.music]);
        if (found && found !== "gone") named++;
        return found;
      }));
      if (answers.includes(null)) break;       // no answer: tried again at the next start or paste
    }
    if (named) await copyToDisk();
  } catch (e) {
    console.error("links could not be looked up:", e);
  } finally {
    k.looking = false;
  }
}

/** Joins the imported files on disk to their links, making a link again for a file that has none. */
export async function tieLinks(): Promise<void> {
  await restored();
  const songs = await query<{ id: string; path: string; title: string; artist: string }>(
    `select id, path, title, artist from songs where root = 'added' and path like $1 and not missing and problem is null
        and not exists (select from links l where l.song_id = songs.id)`, [`${IMPORTS}/%`]);
  let changed = false;
  for (const song of songs) {
    const id = idInName(song.path);
    if (!id) continue;
    changed = true;
    await query(`insert into links (video_id, title, author, song_id) values ($1, $2, $3, $4)
       on conflict (video_id) do update set song_id = $4, title = coalesce(links.title, $2), author = coalesce(links.author, $3)`,
      [id, song.title, song.artist || null, song.id]);
  }
  if (changed) await copyToDisk();
  await tieVideos();
}

/** Matches the videos on disk to their links, so they are found again without the database. */
async function tieVideos() {
  const names = await readdir(/*turbopackIgnore: true*/ VIDEOS).catch((e) => { if (e.code === "ENOENT") return [] as string[]; throw e; });
  const files = names.filter((n) => !n.startsWith(".") && idInName(n));
  await query("update links set video_file = null, video_sound = false where video_file is not null and not video_file = any($1)", [files]);
  await query(`update links l set video_file = f.name from unnest($1::text[], $2::text[]) as f (id, name)
     where l.video_id = f.id and l.video_file is null`, [files.map((n) => idInName(n)), files]);
}
