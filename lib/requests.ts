import { randomUUID } from "node:crypto";
import { requestIn } from "./asked.ts";
import { blockedBy } from "./blocked.ts";
import { blocks } from "./block-list.ts";
import { query } from "./db.ts";
import { HEARD_BY_ALL } from "./access.ts";
import { videoId } from "./youtube.ts";

// Songs that listeners ask for (D11). The admin answers; until then nothing is fetched, not even what a link is called.

/** How many one person may have waiting. */
export const MOST_WAITING = 10;
export type Answer = "waiting" | "taken" | "refused";
export type Request = { id: string; said: string; video: string | null; /** What was written beside a link. */ named: string | null; state: Answer; at: string; song: string | null; title: string | null };
export type Asked = Request & { person: string; who: string; failed: boolean; cover?: boolean };

/** What someone asked for, the newest first, with the song when it is there and they can hear it. */
export const requestsOf = (person: string) => query<Request>(
  `select r.id, r.said, r.named, r.video_id as video, r.state, r.made_at as at, s.id as song, s.title from requests r
     left join lateral (select songs.id, songs.title from links k join songs on songs.id = k.song_id and not songs.missing and songs.problem is null where k.video_id = r.video_id and r.state = 'taken' limit 1) s on true
    where r.person_id = $1 order by r.made_at desc limit 50`, [person]);

/** Whether this one may ask for songs at all (D175). */
export const mayAsk = async (person: string) => (await query<{ may: boolean }>("select may_ask as may from people where id = $1", [person]))[0]?.may ?? false;
export async function ask(person: string, text: unknown): Promise<"sent" | "unclear" | "many" | "again" | "not-you" | "blocked" | "unnamed"> {
  if (!(await mayAsk(person))) return "not-you";
  const asked = requestIn(text);
  if (!asked) return "unclear";
  const all = await blocks();
  if (all.length && asked.video && !asked.named) return "unnamed";      // nothing is looked up before the admin answers (D84), so nobody knows what is behind it
  if (blockedBy(asked.named ?? asked.said, all)) return "blocked";
  const [had] = await query<{ n: number; again: boolean }>(`select (count(*) filter (where state = 'waiting'))::int as n, coalesce(bool_or(lower(said) = lower($2) and state <> 'refused'), false) as again
     from requests where person_id = $1`, [person, asked.said]);
  if (had.again) return "again";
  if (had.n >= MOST_WAITING) return "many";
  await query("insert into requests (id, person_id, said, video_id, named) values ($1, $2, $3, $4, $5)", [randomUUID(), person, asked.said, asked.video, asked.named ?? null]);
  return "sent";
}
/** Takes one's own request back while it waits. */
export const withdraw = async (person: string, id: string) => (await query("delete from requests where id = $1 and person_id = $2 and state = 'waiting' returning 1", [id, person])).length > 0;

// ---- for the admin
export const allRequests = () => query<Asked>(
  `select r.id, r.said, r.named, r.video_id as video, r.state, r.made_at as at, r.person_id as person, p.known_as as who, s.cover_type is not null as cover, s.id as song, coalesce(s.title, k.title) as title, k.problem is not null as failed
     from requests r join people p on p.id = r.person_id left join links k on k.video_id = r.video_id left join songs s on s.id = k.song_id and not s.missing and s.problem is null
    order by r.state <> 'waiting', case when r.state = 'waiting' then r.made_at end, r.answered_at desc limit 1000`);
export const waitingRequests = async () => (await query<{ n: number }>("select count(*)::int as n from requests where state = 'waiting'"))[0].n;
/** Says yes, with the link to get it from: its own, or one the admin found for a name. */
export async function take(id: string, link: unknown): Promise<string | null> {
  const [asked] = await query<{ video_id: string | null }>("select video_id from requests where id = $1", [id]);
  const video = (typeof link === "string" && link.trim() ? videoId(link.trim()) : asked?.video_id) ?? null;
  if (!asked || !video) return null;
  await query("update requests set state = 'taken', video_id = $2, answered_at = now() where id = $1", [id, video]);
  return video;
}
export const refuseRequest = async (id: string) => (await query("update requests set state = 'refused', answered_at = now() where id = $1 and state = 'waiting' returning 1", [id])).length > 0;

// ---- what invited people hear
export async function sharing(): Promise<{ imports: boolean; heard: number; songs: number }> {
  const [row] = await query<{ imports: boolean; heard: number; songs: number }>(`select coalesce((select value = 'true'::jsonb from settings where name = 'share imports'), false) as imports,
    (count(*) filter (where ${HEARD_BY_ALL}))::int as heard, count(*)::int as songs from songs s where not s.missing and s.problem is null`);
  return row;
}
export const shareImports = (on: boolean) => query("insert into settings (name, value) values ('share imports', $1) on conflict (name) do update set value = $1", [JSON.stringify(on)]);
/** Whether invited people hear one song. */
export const isShared = async (id: string) => (await query<{ shared: boolean }>(`select ${HEARD_BY_ALL} as shared from songs s where id = $1`, [id]))[0]?.shared ?? null;
export const shareSong = async (id: string, on: boolean) => (await query("update songs set shared = $2 where id = $1 returning 1", [id, on])).length > 0;
