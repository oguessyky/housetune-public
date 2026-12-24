import type { NextRequest } from "next/server";
import { nextSongs } from "../../../../lib/plays.ts";
import { isId } from "../../../../lib/songs.ts";

export const dynamic = "force-dynamic";

/** Songs whoever asks may like to hear next: `?after=` the one now, `&not=id,id`, `&n=20`. */
export async function GET(request: NextRequest) {
  const asked = request.nextUrl.searchParams, after = asked.get("after"), not = (asked.get("not") ?? "").split(",").filter(isId).slice(0, 200);
  return Response.json({ songs: await nextSongs(request.headers.get("x-housetune-pass") ?? "key", after && isId(after) ? after : null, not, Math.min(50, Math.max(1, Math.floor(Number(asked.get("n")) || 20)))) },
    { headers: { "cache-control": "no-store" } });
}
