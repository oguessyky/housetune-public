import { createHash } from "node:crypto";
import { query } from "./db.ts";

/** A short code for a song and a place in it. It is a hash, so the link says neither. */
export async function share(song: string, at: number): Promise<string | null> {
  const [found] = await query<{ root: string; path: string }>("select root, path from songs where id = $1 and not missing", [song]);
  if (!found) return null;
  const ms = Math.round(at * 1000), code = createHash("sha256").update(`${song}\n${found.root}/${found.path}\n${ms}`).digest("base64url").slice(0, 10);
  await query("insert into shares (code, root, path, at_ms) values ($1, $2, $3, $4) on conflict do nothing", [code, found.root, found.path, ms]);
  return code;
}

export async function shared(code: string): Promise<{ song: string; at: number } | null> {
  const [found] = await query<{ song: string; at_ms: number }>(
    `select s.id as song, h.at_ms from shares h join songs s on s.root = h.root and s.path = h.path and not s.missing and s.problem is null where h.code = $1`, [code]);
  return found ? { song: found.song, at: found.at_ms / 1000 } : null;
}
