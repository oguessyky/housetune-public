import { promisify } from "node:util";
import { gunzip } from "node:zlib";
import { rhythmOf } from "../../../../../lib/rhythms.ts";
import { isId } from "../../../../../lib/songs.ts";

/** 200 with the rhythm, 202 while it is being learned (ask again), 404 when there is none. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const map = isId(id) ? await rhythmOf(id) : null;
  if (!map) return new Response(null, { status: 404 });
  if (map === "waiting") return new Response(null, { status: 202, headers: { "cache-control": "no-store" } });
  // Next squeezes what it sends by itself, and would do it twice if this were sent as it is kept
  return new Response(new Uint8Array(await promisify(gunzip)(map)), {
    headers: { "content-type": "application/json", "cache-control": "private, no-cache" },
  });
}
