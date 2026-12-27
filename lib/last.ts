import { query } from "./db.ts";
import type { KeptQueue, Last } from "./devices.ts";
import { Notes } from "./notes.ts";

// What somebody played last, for their other devices (D163). It is told every ten seconds, so it stays in memory, and is written down once a minute and when they stop.
// Each side has its own people, so nobody else changes it meanwhile.

type Kept = Omit<Last, "queue"> & { queue: KeptQueue | null; /** To know a newer one by. */ seen: string };
const holder = globalThis as typeof globalThis & { housetuneLast?: Notes<Kept> };
const notes = () => (holder.housetuneLast ??= new Notes<Kept>((who, { song, at, device, queue, seen }) => query(
  `insert into last_played (who, song_id, at_s, device, queue, seen_at) select $1, id, $3, $4, $5, $6 from songs where id = $2 and ($1 = 'admin' or exists (select from people where id::text = $1))
     on conflict (who) do update set song_id = $2, at_s = $3, device = $4, queue = $5, seen_at = $6`, [who, song, at, device, queue && JSON.stringify(queue), seen]), { calm: 15_000, most: 60_000 }));
const there = async (song: string) => (await query("select 1 from songs where id = $1 and not missing and problem is null", [song])).length > 0;
async function known(who: string): Promise<Kept | null> {
  const told = notes().get(who);
  if (told) return told;
  const [row] = await query<Omit<Kept, "seen"> & { seen: Date }>("select song_id as song, at_s::float8 as at, device, queue, seen_at as seen from last_played where who = $1", [who]);
  return row ? { ...row, seen: row.seen.toISOString() } : null;
}

/** Null when it is a song they do not have any more. */
export const lastOf = async (who: string): Promise<Kept | null> => { const last = await known(who); return last && (await there(last.song)) ? last : null; };
export async function keepLast(who: string, { queue, ...told }: Last): Promise<boolean> {
  if (!(await there(told.song))) return false;
  const before = queue ? null : await known(who);
  notes().put(who, { ...told, queue: queue ?? (before?.device === told.device ? before.queue : null), seen: new Date().toISOString() });
  return true;
}
