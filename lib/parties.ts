import { randomUUID } from "node:crypto";
import { query, together, type Ask } from "./db.ts";
import { PARTY, sessionIn, type Session } from "./door.ts";
import { MOST_GUESTS, MOST_WISHES, codeIn, inTurn, newPartyCode, type Turn } from "./party.ts";
import { hashOf, newCode } from "./password.ts";
import { ADMIN } from "./side.ts";
import { COLUMNS, matching, type Song } from "./songs.ts";

// A party (D87): one screen plays, and guests ask for songs from their phones. A guest has a name for the night and no account.

const HOURS = 12;
export type Wished = { id: string; who: string; song: Song };
export type Party = { code: string; guests: string[]; now: Wished | null; wishes: Wished[] };
type Row = Turn & { who: string; state: string; song: string };

/** All that was asked for: in the order it is sung, and what is sung now. */
async function wishesOf(party: string, ask: Ask = query): Promise<{ now: Row | null; waiting: Row[] }> {
  const rows = await ask<Row & { sang: number | null }>(`select w.id, w.guest_id as guest, g.name as who, w.state, w.place, w.song_id as song, extract(epoch from w.made_at)::float8 as at, extract(epoch from w.sang_at)::float8 as sang
     from wishes w join party_guests g on g.id = w.guest_id where w.party_id = $1 order by w.made_at, w.id`, [party]);
  const sang = new Map<string, number>();
  for (const r of rows) if (r.sang) sang.set(r.guest, Math.max(sang.get(r.guest) ?? 0, r.sang));
  return { now: rows.find((r) => r.state === "now") ?? null, waiting: inTurn(rows.filter((r) => r.state === "waiting"), sang) };
}

/** One at a time at each party, so what is counted is still so when it is written. */
const one = (ask: Ask, party: string) => ask("select pg_advisory_xact_lock(724502, hashtext($1))", [party]);

// ---- for the screen
/** Whose party it is: a person's, or the admin side's own one, whichever browser it is opened in. */
export const hostOf = (request: Request) => (ADMIN ? "admin" : request.headers.get("x-housetune-pass")!);
const ownOf = async (host: string) => (await query<{ id: string; code: string }>("select id, code from parties where host = $1 and home = $2 and until > now() order by made_at desc limit 1", [host, ADMIN]))[0];

/** The party on this screen. Asking for it keeps it going. */
export async function partyOf(host: string): Promise<Party | null> {
  const own = await ownOf(host);
  if (!own) return null;
  await query(`update parties set until = now() + interval '${HOURS} hours' where id = $1 and until < now() + interval '${HOURS - 1} hours'`, [own.id]);
  const [{ now, waiting }, guests] = await Promise.all([wishesOf(own.id), query<{ name: string }>("select name from party_guests where party_id = $1 order by made_at", [own.id])]);
  const ids = [...new Set([...(now ? [now] : []), ...waiting].map((w) => w.song))];
  const songs = new Map((ids.length ? await query<Song>(`select ${COLUMNS} from songs where id = any($1::uuid[]) and not missing and problem is null`, [ids]) : []).map((s) => [s.id, s]));
  const full = (w: Row): Wished[] => { const song = songs.get(w.song); return song ? [{ id: w.id, who: w.who, song }] : []; };
  return { code: own.code, guests: guests.map((g) => g.name), now: now ? full(now)[0] ?? null : null, wishes: waiting.flatMap(full) };
}
export async function startParty(host: string): Promise<void> {
  if (await ownOf(host)) return;
  await query("delete from parties where until < now()");      // the names of a night are not kept
  for (let tries = 0; tries < 5; tries++) {
    const made = await query(`insert into parties (id, code, host, until${ADMIN ? ", home" : ""}) values ($1, $2, $3, now() + interval '${HOURS} hours'${ADMIN ? ", true" : ""}) on conflict (code) do nothing returning 1`, [randomUUID(), newPartyCode(), host]);
    if (made.length) return;
  }
  throw new Error("no code was free");
}
/** Everything about it is forgotten with it. */
export const endParty = (host: string) => query("delete from parties where host = $1 and home = $2", [host, ADMIN]);
/** What the screen plays: a guest's wish, or something of its own. `again`: the wish before it was not over, and comes back. */
export async function singNow(host: string, id: string | null, again: boolean): Promise<void> {
  const own = await ownOf(host);
  if (!own) return;
  await together(async (ask) => {
    await ask(`update wishes set ${again ? "state = 'waiting', place = 0, sang_at = null" : "state = 'sung'"} where party_id = $1 and state = 'now' and id is distinct from $2`, [own.id, id]);
    if (id) await ask("update wishes set state = 'now', sang_at = now() where party_id = $1 and id = $2 and state <> 'now'", [own.id, id]);
  });
}
export async function putInOrder(host: string, ids: string[]): Promise<void> {
  const own = await ownOf(host);
  if (own) await query("update wishes w set place = o.n from unnest($2::uuid[]) with ordinality as o (id, n) where w.id = o.id and w.party_id = $1 and w.state = 'waiting'", [own.id, ids]);
}
export async function takeOutWish(host: string, id: string): Promise<void> {
  const own = await ownOf(host);
  if (own) await query("delete from wishes where party_id = $1 and id = $2 and state = 'waiting'", [own.id, id]);
}

// ---- for a guest's phone
type Guest = { id: string; name: string; party: string; code: string; home: boolean };
const guestBy = async (id: string) => (await query<Guest>("select g.id, g.name, p.id as party, p.code, p.home from party_guests g join parties p on p.id = g.party_id where g.id = $1 and p.until > now()", [id]))[0];
/** Who a phone is at a party that still goes on. */
export async function guestOf(headers: Headers): Promise<Session | null> {
  const value = sessionIn(headers, PARTY), guest = value ? await guestBy(hashOf(value)) : null;
  return guest ? { id: guest.id, person: guest.id, guest: true } : null;
}
/** What the cookie is to hold, or why not. */
export async function joinParty(code: string, name: string): Promise<{ value: string } | "over" | "full" | "taken"> {
  const [party] = await query<{ id: string }>("select id from parties where code = $1 and until > now()", [codeIn(code)]);
  if (!party) return "over";
  return together(async (ask) => {
    await one(ask, party.id);
    const [{ n }] = await ask<{ n: number }>("select count(*)::int as n from party_guests where party_id = $1", [party.id]);
    if (n >= MOST_GUESTS) return "full";
    const value = newCode(32), made = await ask("insert into party_guests (id, party_id, name) values ($1, $2, $3) on conflict (party_id, lower(name)) do nothing returning 1", [hashOf(value), party.id, name.trim()]);
    return made.length ? { value } : "taken";
  });
}
export const leaveParty = (id: string) => query("delete from party_guests where id = $1", [id]);

/** The admin's guests may pick from everything, because it is only heard from the admin's own screen. */
const from = (guest: Guest) => (guest.home ? "party_songs" : "songs"), able = (guest: Guest) => (guest.home ? "true" : "not missing and problem is null");
export type Seen = { id: string; song: string; title: string; artist: string; who: string; mine: boolean };
export type AtParty = { name: string; code: string; now: Seen | null; wishes: Seen[] };
export async function atParty(id: string): Promise<AtParty | null> {
  const guest = await guestBy(id);
  if (!guest) return null;
  const { now, waiting } = await wishesOf(guest.party), ids = [...(now ? [now] : []), ...waiting].map((w) => w.song);
  const names = new Map((ids.length ? await query<{ id: string; title: string; artist: string }>(`select id, title, artist from ${from(guest)} where id = any($1::uuid[])`, [ids]) : []).map((s) => [s.id, s]));
  const seen = (w: Row): Seen[] => { const s = names.get(w.song); return s ? [{ id: w.id, song: s.id, title: s.title, artist: s.artist, who: w.who, mine: w.guest === id }] : []; };
  return { name: guest.name, code: guest.code, now: now ? seen(now)[0] ?? null : null, wishes: waiting.flatMap(seen) };
}
export type Pick = { id: string; title: string; artist: string };
export async function songsFor(id: string, search: string): Promise<Pick[]> {
  const guest = await guestBy(id), values: unknown[] = [];
  if (!guest) return [];
  const where = [able(guest), ...matching(search, values)];
  return query<Pick>(`select id, title, artist from ${from(guest)} where ${where.join(" and ")} order by lower(artist), lower(album), track, lower(title), id limit 60`, values);
}
export async function askAtParty(id: string, song: string): Promise<"sent" | "gone" | "many" | "again"> {
  const guest = await guestBy(id);
  if (!guest || !(await query(`select 1 from ${from(guest)} where id = $1 and ${able(guest)}`, [song])).length) return "gone";
  return together(async (ask) => {
    await one(ask, guest.party);
    const { now, waiting } = await wishesOf(guest.party, ask);
    if ([now, ...waiting].some((w) => w?.song === song)) return "again";
    if (waiting.filter((w) => w.guest === id).length >= MOST_WISHES) return "many";
    await ask("insert into wishes (id, party_id, guest_id, song_id) values ($1, $2, $3, $4)", [randomUUID(), guest.party, id, song]);
    return "sent";
  });
}
export const takeBackWish = (id: string, wish: string) => query("delete from wishes where id = $1 and guest_id = $2 and state = 'waiting'", [wish, id]);
