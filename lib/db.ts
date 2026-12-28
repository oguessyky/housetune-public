import { readFileSync } from "node:fs";
import pg from "pg";
import { CLOSE, DB_KEY, letListen } from "./access.ts";
import { ADMIN } from "./side.ts";

const STEPS = [
  `create extension if not exists pg_trgm;
   create table songs (
     id uuid primary key,
     root text not null check (root in ('music', 'added')),
     path text not null,
     size bigint not null,
     mtime_ms bigint not null,
     title text not null,
     artist text not null,
     album text not null,
     track int not null default 0,
     duration real,
     converted boolean not null default false,
     cover_type text,
     embedded_lyrics text,
     problem text,
     missing boolean not null default false,
     added_at timestamptz not null default now(),
     search text generated always as (lower(title || ' ' || artist || ' ' || album)) stored,
     unique (root, path)
   );
   create index songs_in_order on songs (lower(artist), lower(album), track, lower(title), id)
     where not missing and problem is null;
   create index songs_search on songs using gin (search gin_trgm_ops);
   create table lyrics (
     song_id uuid primary key references songs (id) on delete cascade,
     source text not null,
     raw text,
     checked_at timestamptz not null default now()
   );`,
  `create table links (
     video_id text primary key check (video_id ~ '^[A-Za-z0-9_-]{11}$'),
     title text,
     author text,
     added_at timestamptz not null default now(),
     nameless boolean not null default false,
     wanted boolean not null default false,
     problem text,
     song_id uuid references songs (id) on delete set null
   );
   create index links_newest on links (added_at desc, video_id);
   create index links_wanted on links (added_at) where wanted;
   create index links_song on links (song_id);`,
  // videos read before this are read once more, to learn whether they have a picture
  `alter table songs add column video boolean not null default false;
   update songs set mtime_ms = 0 where converted;
   create index songs_newest on songs (added_at desc, id desc) where not missing and problem is null;
   alter table links add column video_wanted boolean not null default false;
   alter table links add column video_problem text;
   alter table links add column video_file text;
   create index links_video_wanted on links (added_at) where video_wanted;`,
  `create table rhythms (
     song_id uuid primary key references songs (id) on delete cascade,
     version int not null,
     map bytea,
     problem text,
     made_at timestamptz not null default now()
   );`,
  `alter table songs add column readings text not null default '';
   alter table songs add column read_by int not null default 0;
   create index songs_readings on songs using gin (readings gin_trgm_ops);
   create index songs_unread on songs (read_by);
   create table playlists (
     id uuid primary key,
     name text not null,
     made_at timestamptz not null default now()
   );
   create table playlist_songs (
     playlist_id uuid not null references playlists (id) on delete cascade,
     root text not null,
     path text not null,
     position int not null,
     primary key (playlist_id, root, path)
   );`,
  // what a video was fetched with before had no sound in it; lib/importer.ts puts the song's in
  `alter table links add column video_sound boolean not null default false;
   alter table lyrics add column found_by int not null default 0;
   alter table lyrics add column shift real not null default 0;
   create table shares (
     code text primary key,
     root text not null,
     path text not null,
     at_ms int not null
   );`,
  // what was heard in a song, by YouTube or by the listening AI: kept, so nothing listens twice
  `alter table links add column music boolean not null default false;
   alter table links add column fetched_at timestamptz;
   create table heard (
     song_id uuid not null references songs (id) on delete cascade,
     by text not null check (by in ('captions', 'ears')),
     version int not null,
     language text,
     words jsonb,
     made_at timestamptz not null default now(),
     primary key (song_id, by)
   );
   alter table lyrics add column ears int not null default 0;
   alter table songs add column listen boolean not null default false;
   create index songs_listen on songs (added_at) where listen;
   alter table songs add column credits text[] generated always as (
     regexp_split_to_array(btrim(artist), '\\s*,\\s+(?!the\\M|jr\\M|inc\\M)|\\s+(?:feat|ft)\\.?\\s+', 'i')) stored;
   create index songs_credits on songs using gin (credits);`,
  // links saved before Housetune knew that some are sound only are asked about once more
  `alter table links add column asked boolean not null default false;
   -- each song without its singer, and the singer alone, are files beside this; sung is from when to when there is singing
   create table parts (
     song_id uuid primary key references songs (id) on delete cascade,
     version int not null,
     there boolean not null,
     sung jsonb,
     made_at timestamptz not null default now()
   );
   -- when each word of a song's lyrics is sung: what the AI told about them, and the lyrics that made
   create table placed (
     song_id uuid primary key references songs (id) on delete cascade,
     of text not null,
     told jsonb,
     raw text,
     placed_by int not null,
     made_at timestamptz not null default now()
   );
   -- the names a song goes by when they are not the ones in its file, which still find it
   create table own_names (
     song_id uuid primary key references songs (id) on delete cascade,
     title text not null,
     artist text not null,
     by text not null check (by in ('hand', 'found'))
   );
   alter table songs add column also text not null default '';
   alter table songs drop column search;
   alter table songs add column search text generated always as (lower(title || ' ' || artist || ' ' || album || ' ' || also)) stored;
   create index songs_search on songs using gin (search gin_trgm_ops);
   -- what each person played, and how much of it: only their own next songs are chosen by it
   create table plays (
     id bigint generated always as identity primary key,
     who text not null,
     song_id uuid not null references songs (id) on delete cascade,
     heard real not null,
     at timestamptz not null default now()
   );
   create index plays_whose on plays (who, at desc);
   alter table rhythms add column sound real[];
   -- the lyrics as they were before that, and the sound around each line's start: what the timing of lines is taught with
   alter table placed add column before text, add column near bytea, add column own boolean not null default false;
   create table learned (name text primary key, net jsonb, before real not null, after real not null, lines int not null, songs int not null, from_what text not null, made_at timestamptz not null default now());
   -- subtitles that people wrote for a video, in the languages someone asked for (null: there are none)
   create table subtitles (song_id uuid not null references songs (id) on delete cascade, language text not null, lines jsonb, made_at timestamptz not null default now(), primary key (song_id, language));
   alter table links add column sound_only boolean not null default false;`,
  `-- YouTube's words, taken for lyrics, told the AI which language to listen for (D68): where that was one in Latin letters the song is heard again
   delete from heard h using lyrics l where l.song_id = h.song_id and h.by = 'ears' and l.source = 'heard' and h.language not in ('zh', 'ja', 'ko');
   update songs set listen = true where not exists (select from heard h where h.song_id = songs.id and h.by = 'ears') and exists (select from lyrics l where l.song_id = songs.id and l.source = 'heard');
   update lyrics set found_by = 0, ears = 0 where source = 'heard';`,
  `-- lines were lost when lyrics were put in time (D69). What the AI told is kept, so this is quick
   update songs set listen = true where exists (select from placed p where p.song_id = songs.id and p.told is not null);`,
  `-- what stands below a video, which may be its lyrics (D71); null until it was asked for. Songs from a video are looked at again for it
   alter table links add column says text;
   update songs set listen = true where exists (select from links l where l.song_id = songs.id);`,
  `-- the people who may listen, how they get in, and what they ask for (D83). Codes and passwords are only kept as hashes
   create table people (id uuid primary key, name text not null, password text not null, made_at timestamptz not null default now());
   create unique index people_names on people (lower(name));
   create table sessions (id text primary key, person_id uuid not null references people (id) on delete cascade,
     made_at timestamptz not null default now(), seen_at timestamptz not null default now(), until timestamptz not null);
   create index sessions_whose on sessions (person_id);
   create table invites (id uuid primary key, code text not null unique, note text not null default '', person_id uuid references people (id) on delete cascade,
     made_at timestamptz not null default now(), until timestamptz not null);
   create table requests (id uuid primary key, person_id uuid not null references people (id) on delete cascade, said text not null, video_id text,
     state text not null default 'waiting' check (state in ('waiting', 'taken', 'refused')), made_at timestamptz not null default now(), answered_at timestamptz);
   create index requests_whose on requests (person_id, made_at desc);
   create index requests_for on requests (video_id) where state = 'taken';
   create table settings (name text primary key, value jsonb not null);
   -- whether invited people hear a song; null: as it is for all songs of its kind
   alter table songs add column shared boolean;`,
  `-- parties (D87): a screen that plays, the guests who joined with its code, and the songs they ask for. \`home\`: started on the admin's side
   create table parties (id uuid primary key, code text not null unique, host text not null, home boolean not null default false,
     made_at timestamptz not null default now(), until timestamptz not null);
   create index parties_whose on parties (host);
   create table party_guests (id text primary key, party_id uuid not null references parties (id) on delete cascade, name text not null, made_at timestamptz not null default now());
   create unique index party_names on party_guests (party_id, lower(name));
   create table wishes (id uuid primary key, party_id uuid not null references parties (id) on delete cascade, guest_id text not null references party_guests (id) on delete cascade,
     song_id uuid not null references songs (id) on delete cascade, state text not null default 'waiting' check (state in ('waiting', 'now', 'sung')),
     place int, made_at timestamptz not null default now(), sang_at timestamptz);
   create index wishes_of on wishes (party_id, state);
   alter table parties enable row level security;`,
  `-- what only one listener heard is not shown (D88): such a song is listened to again, with the music around the singer, and only what both heard is
   alter table heard drop constraint heard_by_check;
   alter table heard add constraint heard_by_check check (by in ('captions', 'ears', 'again'));
   alter table lyrics add column unsure boolean not null default false;`,
  `-- words that the admin wrote or put right (D113): they go before all others
   create table own_lyrics (song_id uuid primary key references songs (id) on delete cascade, raw text not null, made_at timestamptz not null default now());
   -- songs that seem to be the same, and are not (D114)
   create table apart (one uuid not null references songs (id) on delete cascade, other uuid not null references songs (id) on delete cascade, primary key (one, other));`,
  `-- what is seen in a song's video, for the lyrics that stand in it (D118); \`film\` is the file it was found in
   create table studies (song_id uuid primary key references songs (id) on delete cascade, version int not null, film text not null, cells bytea, made_at timestamptz not null default now());`,
  `-- a part of the song is sung with words that its published lyrics do not have (D126): they may stand in its video
   alter table lyrics add column gap boolean not null default false;`,
  `-- whether every line was for this very recording (D142), so that none is left out when it is learned anew where lines start
   alter table placed add column whole boolean not null default false;`,
  `-- lyrics that invited people suggest, and what they say is wrong (D145): they may only add one that waits, and take it back
   create table fixes (id uuid primary key, song_id uuid not null references songs (id) on delete cascade, person_id uuid not null references people (id) on delete cascade,
     kind text not null check (kind in ('words', 'report')), what text, at_s real, said text not null default '', raw text, before text,
     state text not null default 'waiting' check (state in ('waiting', 'taken', 'refused')), made_at timestamptz not null default now(), answered_at timestamptz);
   create index fixes_whose on fixes (person_id, made_at desc);
   create index fixes_waiting on fixes (made_at) where state = 'waiting';
   alter table fixes enable row level security;`,
  `-- the admin knows somebody by the name on their invite, they sign in with a username, and what they show themselves is their own (D146).
   -- Who was invited before has none of these and is let go: "no need to care for current invited user, you may just wipe it"
   update songs set shared = true where shared is null and id in (select k.song_id from requests r join links k on k.video_id = r.video_id where r.state = 'taken');
   delete from plays where who in (select id::text from people);
   delete from parties where host in (select id::text from people);
   delete from people;
   delete from invites;
   alter table people add column known_as text not null, add column shown text;`,
  `-- how large each song's video is, whether a smaller copy is played, and whether it waits for that (D159)
   create table films (song_id uuid primary key references songs (id) on delete cascade, film text not null, wide int, high int, small boolean not null default false, held boolean not null default false, failed boolean not null default false);`,
  `-- what somebody says is wrong is listened to again before the admin is told (D161): what came of it, the lyrics that would be put there, the ones they were found for, and what is heard at that place
   alter table fixes add column checked text check (checked in ('found', 'same', 'own', 'failed')), add column checked_at timestamptz, add column base text, add column hears text;
   -- what each person played last, for their other devices (D163)
   create table last_played (who text primary key, song_id uuid not null references songs (id) on delete cascade, at_s real not null, device text not null, queue jsonb, seen_at timestamptz not null default now());`,
  `-- what was found for a report could have words twice: those that wait are listened to again (D165)
   update fixes set checked = null, checked_at = null, raw = null, base = null, hears = null, made_at = now() where kind = 'report' and state = 'waiting' and checked is not null;
   -- a song that was taken for one in Latin is listened to again (D166)
   update songs set listen = true where id in (select song_id from heard where by = 'ears' and language = 'la');
   update lyrics set found_by = 0, ears = 0 where song_id in (select song_id from heard where by = 'ears' and language = 'la');
   delete from heard where by in ('ears', 'again') and song_id in (select song_id from heard where by = 'ears' and language = 'la');`,
  `-- a report that words are wrong was compared with the video's own words, and told that nothing else was found: it is looked at again (D167)
   update fixes set checked = null, checked_at = null, made_at = now() where kind = 'report' and state = 'waiting' and what <> 'time' and checked = 'same';`,
  `-- parts of a song that the admin wants listened to again, in a report or without one: then nobody sent it (D171)
   alter table fixes alter person_id drop not null, add column parts jsonb;`,
  `-- singers and songs that nobody can ask for, what was written beside a link (D174), and who may ask at all (D175)
   create table blocked (id uuid primary key, kind text not null check (kind in ('singer', 'song')), name text not null, made_at timestamptz not null default now());
   create unique index blocked_once on blocked (kind, lower(name));
   alter table requests add column named text;
   alter table people add column may_ask boolean not null default true;
   alter table invites add column may_ask boolean not null default true;`,
];

const kept = globalThis as typeof globalThis & { housetuneDb?: { pool: pg.Pool; ready?: Promise<void> } };

/** The listening side comes in with the password the admin side made for it. */
function asListener(address: string) { const url = new URL(address); url.password = readFileSync(/*turbopackIgnore: true*/ DB_KEY, "utf8").trim(); return url.href; }
function db() {
  if (!kept.housetuneDb) {
    const pool = new pg.Pool({ connectionString: ADMIN ? process.env.DATABASE_URL : asListener(process.env.DATABASE_URL!), max: 10 });
    pool.on("error", (e) => console.error("database connection lost:", e.message));
    kept.housetuneDb = { pool };
  }
  return kept.housetuneDb;
}

/** On the admin side only: brings the tables up to date, one step at a time; two starting at once wait for each other. */
async function prepare(pool: pg.Pool) {
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query("select pg_advisory_xact_lock(724501)");
    await client.query(CLOSE);
    await client.query("create table if not exists schema_steps (step int primary key)");
    const { rows } = await client.query("select coalesce(max(step), 0) as done from schema_steps");
    for (let step = rows[0].done; step < STEPS.length; step++) {
      await client.query(STEPS[step]);
      await client.query("insert into schema_steps values ($1)", [step + 1]);
    }
    await letListen(client);
    await client.query("commit");
  } catch (e) {
    await client.query("rollback").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

async function ready() {
  const held = db();
  if (ADMIN) await (held.ready ??= prepare(held.pool).catch((e) => { held.ready = undefined; throw e; }));
  return held.pool;
}
export type Ask = <Row extends pg.QueryResultRow>(text: string, values?: unknown[]) => Promise<Row[]>;
export const query: Ask = async <Row extends pg.QueryResultRow>(text: string, values: unknown[] = []) => (await (await ready()).query<Row>(text, values)).rows;
/** Several changes that count only when all of them did. */
export async function together<T>(work: (ask: Ask) => Promise<T>): Promise<T> {
  const client = await (await ready()).connect();
  try {
    await client.query("begin");
    const made = await work(async (text, values = []) => (await client.query(text, values)).rows as never);
    await client.query("commit");
    return made;
  } catch (e) { await client.query("rollback").catch(() => {}); throw e; } finally { client.release(); }
}
