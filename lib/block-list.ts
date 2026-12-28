import { randomUUID } from "node:crypto";
import { blockedBy, blockIn, type Block } from "./blocked.ts";
import { query } from "./db.ts";

// The list of singers and songs that cannot be asked for (D174). The listening side reads it to turn a request away, and never shows it.

export type Blocked = Block & { id: string };
export const blocks = () => query<Blocked>("select id, kind, name from blocked order by lower(name), kind");

/** Blocks one, and answers what waits already and is blocked with it. Gives how many those were, or null when it is no name. */
export async function block(body: unknown): Promise<number | null> {
  const is = blockIn(body);
  if (!is) return null;
  await query("insert into blocked (id, kind, name) values ($1, $2, $3) on conflict (kind, lower(name)) do nothing", [randomUUID(), is.kind, is.name]);
  const waiting = await query<{ id: string; text: string }>("select r.id, coalesce(k.title, r.named, r.said) as text from requests r left join links k on k.video_id = r.video_id where r.state = 'waiting'"), ids = waiting.filter((r) => blockedBy(r.text, [is])).map((r) => r.id);
  if (ids.length) await query("update requests set state = 'refused', answered_at = now() where id = any($1) and state = 'waiting'", [ids]);
  return ids.length;
}
export const unblock = async (id: string) => (await query("delete from blocked where id = $1 returning 1", [id])).length > 0;
