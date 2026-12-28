import { randomBytes } from "node:crypto";
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { PoolClient } from "pg";
import { COVERS, CONVERTED, LISTENING, PARTS, ROOTS, VIDEOS } from "./folders.ts";

// What the listening side may see and do in the database (D83). It has a user of its own there, whose tables are views that
// leave out every song the admin keeps back. So a mistake in a page or a call cannot show such a song, and nothing on that
// side, not even somebody who broke into it, can change the music.

/** Music that is not one's own, from YouTube: the admin decides whether invited people hear it (D26, D85). */
export const IMPORTED = "((s.root = 'added' and s.path like 'YouTube/%') or exists (select from public.links k where k.song_id = s.id))";
/** Whether invited people hear a song: what was said for that song, else what goes for all like it. */
export const HEARD_BY_ALL = `coalesce(s.shared,
  not ${IMPORTED} or coalesce((select value = 'true'::jsonb from public.settings where name = 'share imports'), false)
  or exists (select from public.requests r join public.links k on k.video_id = r.video_id where r.state = 'taken' and k.song_id = s.id))`;

const OF_SONGS = ["lyrics", "rhythms", "heard", "placed", "parts", "subtitles", "own_lyrics", "studies"];
const ROLE = "housetune_listen";
/** Taken away before the tables change, and made again after it. */
export const CLOSE = "drop schema if exists listen cascade";
const open = (password: string) => `
  do $$ begin if not exists (select from pg_roles where rolname = '${ROLE}') then create role ${ROLE} login; end if; end $$;
  alter role ${ROLE} with login nosuperuser nocreatedb nocreaterole noreplication connection limit 20 password '${password}';
  alter role ${ROLE} set search_path = listen, public;
  alter role ${ROLE} set statement_timeout = '20s';
  revoke all on all tables in schema public from ${ROLE};
  create schema listen;
  create view listen.songs as select * from public.songs s where ${HEARD_BY_ALL};
  -- which file of a video is played, and not how large it is: that is the admin's to know (D159)
  create view listen.films as select song_id, film, small, held from public.films where song_id in (select id from listen.songs);
  create view listen.links as select video_id, song_id, video_sound, music, video_file from public.links where song_id in (select id from listen.songs);
  ${OF_SONGS.map((t) => `create view listen.${t} as select * from public.${t} where song_id in (select id from listen.songs);`).join("\n  ")}
  -- at a party at home the sound comes from the admin's own screen, so its guests may pick from all songs: the names, and only while it lasts (D87)
  create view listen.party_songs as select id, title, artist, album, track, search, readings from public.songs
    where not missing and problem is null and exists (select from public.parties where home and until > now());
  grant usage on schema listen, public to ${ROLE};
  grant select on all tables in schema listen to ${ROLE};
  grant select on public.playlists, public.playlist_songs to ${ROLE};
  grant select, insert on public.shares to ${ROLE};
  grant select, insert, delete on public.plays, public.requests, public.sessions to ${ROLE};
  grant update (seen_at, until) on public.sessions to ${ROLE};
  grant select, insert, update, delete on public.last_played to ${ROLE};
  -- what they say about lyrics waits for the admin (D145): it cannot be answered from here, nor made up with its answer
  grant select, insert, delete on public.fixes to ${ROLE};
  drop policy if exists look on public.fixes; create policy look on public.fixes for select to ${ROLE} using (true);
  drop policy if exists theirs on public.fixes; create policy theirs on public.fixes for insert to ${ROLE} with check (state = 'waiting' and checked is null and parts is null and person_id is not null);
  drop policy if exists back on public.fixes; create policy back on public.fixes for delete to ${ROLE} using (state = 'waiting');
  -- what the admin calls somebody is written when they join, and cannot be read from here (D146)
  grant select (id, name, password, shown, may_ask), insert (id, name, password, known_as, may_ask), update (password, shown) on public.people to ${ROLE};
  -- to turn a request away; it is never shown there (D174)
  grant select on public.blocked to ${ROLE};
  grant select, delete on public.invites to ${ROLE};
  grant select, insert (id, code, host, until), update (until), delete on public.parties to ${ROLE};
  grant select, insert, delete on public.party_guests to ${ROLE};
  grant select, insert (id, party_id, guest_id, song_id), update (state, place, sang_at), delete on public.wishes to ${ROLE};
  -- the admin's party is there to join, and not to be ended, made longer or made up
  drop policy if exists look on public.parties; create policy look on public.parties for select to ${ROLE} using (true);
  drop policy if exists own on public.parties; create policy own on public.parties to ${ROLE} using (not home) with check (not home);`;

export const DB_KEY = path.join(/*turbopackIgnore: true*/ LISTENING, "db.key");
/** Made once, and read by the listening side, which can see this one folder of the app's own. */
function once(file: string): string {
  try { writeFileSync(file, randomBytes(32).toString("hex"), { flag: "wx", mode: 0o600 }); } catch (e) { if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e; }
  const kept = readFileSync(file, "utf8").trim();
  if (!/^[0-9a-f]{64}$/.test(kept)) throw new Error(`${path.basename(file)} is damaged: delete it, and a new one is made`);
  return kept;
}
/** Lets the listening side in, with a password nobody has to know. */
export async function letListen(client: PoolClient): Promise<void> {
  // it looks into these folders, so they are there before it starts
  for (const folder of [LISTENING, ROOTS.added, CONVERTED, COVERS, PARTS, VIDEOS]) mkdirSync(folder, { recursive: true });
  try { chmodSync(LISTENING, 0o700); } catch { /* not every disk knows whose files are whose */ }
  once(path.join(/*turbopackIgnore: true*/ LISTENING, "secret.key"));
  await client.query(open(once(DB_KEY)));
}
