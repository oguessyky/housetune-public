import { randomUUID } from "node:crypto";
import { STAYS, sessionIn, type Session } from "./door.ts";
import { query, together } from "./db.ts";
import { hashOf, newCode, scramble, unscrambles } from "./password.ts";

// The people who may listen (D10, D18). The admin makes an invite, and the person picks a username and a password with it.
// Three names (D146): `known_as` is the admin's, from the invite; `name` is the username, which is unique; `shown` is what they call themselves, for their own eyes.

/** Days an invite can be used. */
export const INVITED_FOR = 7;
export type Person = { id: string; /** The one on the invite. */ name: string; username: string; since: string; seen: string | null; devices: number; /** Whether they may ask for songs (D175). */ asks: boolean };
export type Invite = { id: string; note: string; until: string; again: boolean; asks: boolean };

// ---- for the listening side
type Known = { session: Session; at: number };
const holder = globalThis as typeof globalThis & { housetuneSessions?: Map<string, Known> };
const seen = () => (holder.housetuneSessions ??= new Map());
const LOOK_AGAIN = 5000, MOST = 5000;      // so a person who is removed is out within seconds

/** Who a browser is signed in as. */
export async function sessionOf(headers: Headers): Promise<Session | null> {
  const value = sessionIn(headers);
  if (!value) return null;
  const id = hashOf(value), had = seen().get(id), now = Date.now();
  if (had && now - had.at < LOOK_AGAIN) return had.session;
  const [row] = await query<{ person: string; old: boolean }>("select person_id as person, seen_at < now() - interval '1 hour' as old from sessions where id = $1 and until > now()", [id]);
  seen().delete(id);
  if (!row) return null;
  if (row.old) await query("update sessions set seen_at = now(), until = now() + make_interval(secs => $2) where id = $1", [id, STAYS]);
  const session = { id, person: row.person };
  seen().set(id, { session, at: now });
  if (seen().size > MOST) for (const old of seen().keys()) { if (seen().size <= MOST * 0.9) break; seen().delete(old); }
  return session;
}
async function signInAs(person: string): Promise<string> {
  const value = newCode(32);
  await query("delete from sessions where until < now()");
  await query("insert into sessions (id, person_id, until) values ($1, $2, now() + make_interval(secs => $3))", [hashOf(value), person, STAYS]);
  return value;
}
/** What the cookie is to hold, or null when the name or the password is wrong. It does not say which. */
export async function signIn(name: string, password: string): Promise<string | null> {
  const [row] = await query<{ id: string; password: string }>("select id, password from people where lower(name) = lower($1)", [name.trim()]);
  return (await unscrambles(password, row?.password ?? null)) ? signInAs(row.id) : null;
}
export async function signOut(id: string): Promise<void> { await query("delete from sessions where id = $1", [id]); seen().delete(id); }
/** Someone as they see themselves. */
export const meOf = async (person: string) => (await query<{ username: string; name: string }>("select name as username, coalesce(shown, name) as name from people where id = $1", [person]))[0] ?? null;
/** What they want to be called, which nobody else sees; null: the username again. */
export const callMe = async (person: string, name: string | null) => { await query("update people set shown = $2 where id = $1", [person, name?.trim() || null]); return meOf(person); };

/** Whether a link can still be used, and for whom when it is for a new password. */
export async function invited(code: string): Promise<{ name: string | null } | null> {
  return (await query<{ name: string | null }>("select p.name from invites i left join people p on p.id = i.person_id where i.code = $1 and i.until > now()", [hashOf(code)]))[0] ?? null;
}
/** Uses an invite up. "taken": the username is someone else's, and the link still works. */
export async function join(code: string, name: string, password: string): Promise<{ value: string } | "used" | "taken"> {
  if (!(await invited(code))) return "used";      // before the slow part
  const kept = await scramble(password);
  try {
    const person = await together(async (ask) => {
      const [invite] = await ask<{ person_id: string | null; note: string; may_ask: boolean }>("delete from invites where code = $1 and until > now() returning person_id, note, may_ask", [hashOf(code)]);
      if (!invite) return null;
      if (invite.person_id) {
        await ask("update people set password = $2 where id = $1", [invite.person_id, kept]);
        await ask("delete from sessions where person_id = $1", [invite.person_id]);
        return invite.person_id;
      }
      const id = randomUUID();
      await ask("insert into people (id, name, password, known_as, may_ask) values ($1, $2, $3, $4, $5)", [id, name.trim(), kept, invite.note, invite.may_ask]);
      return id;
    });
    return person ? { value: await signInAs(person) } : "used";
  } catch (e) { if ((e as { code?: string }).code === "23505") return "taken"; throw e; }
}

// ---- for the admin
export async function everyone(): Promise<{ people: Person[]; invites: Invite[] }> {
  const [people, invites] = await Promise.all([
    query<Person>(`select p.id, p.known_as as name, p.name as username, p.made_at as since, p.may_ask as asks, max(s.seen_at) as seen, (count(s.id) filter (where s.until > now()))::int as devices
      from people p left join sessions s on s.person_id = p.id group by p.id order by lower(p.known_as), lower(p.name)`),
    query<Invite>("select i.id, coalesce(p.known_as, i.note) as note, i.until, p.id is not null as again, coalesce(p.may_ask, i.may_ask) as asks from invites i left join people p on p.id = i.person_id where i.until > now() order by i.made_at desc")]);
  return { people, invites };
}
/** A link that works once. With a person it lets them choose a new password, and any earlier link for that stops. */
export async function invite(note: string, person: string | null, asks = true): Promise<{ id: string; code: string } | null> {
  const id = randomUUID(), code = newCode();
  await query("delete from invites where until < now() or person_id = $1", [person]);
  const made = await query(`insert into invites (id, code, note, person_id, may_ask, until) select $1, $2, $3, $4, $5, now() + make_interval(days => ${INVITED_FOR})
     where $4::uuid is null or exists (select from people where id = $4) returning 1`, [id, hashOf(code), note, person, asks]);
  return made.length ? { id, code } : null;
}
export const letAsk = async (id: string, asks: boolean) => (await query("update people set may_ask = $2 where id = $1 returning 1", [id, asks])).length > 0;
export const takeBack = async (id: string) => (await query("delete from invites where id = $1 returning 1", [id])).length > 0;
/** Signs them out everywhere, and forgets what they played and asked for. */
export async function remove(id: string): Promise<boolean> {
  // what was fetched for them stays with the others
  await query("update songs set shared = true where shared is null and id in (select k.song_id from requests r join links k on k.video_id = r.video_id where r.person_id = $1 and r.state = 'taken')", [id]);
  await query("delete from plays where who = $1", [id]);
  await query("delete from last_played where who = $1", [id]);
  await query("delete from parties where host = $1", [id]);
  return (await query("delete from people where id = $1 returning 1", [id])).length > 0;
}
