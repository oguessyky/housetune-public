import type { NextRequest } from "next/server";
import { anySongs, isId } from "../../../../lib/songs.ts";

export const dynamic = "force-dynamic";

/** A song picked by chance, and not one of `?not=id,id` while there are others. `&n=20` gives a list. */
export async function GET(request: NextRequest) {
  const asked = request.nextUrl.searchParams, not = (asked.get("not") ?? "").split(",").filter(isId).slice(0, 200), n = Number(asked.get("n"));
  const songs = await anySongs(not, n >= 1 ? Math.min(50, Math.floor(n)) : 1);
  if (n >= 1) return Response.json({ songs });
  return songs[0] ? Response.json(songs[0]) : Response.json({ error: "There are no songs yet." }, { status: 404 });
}
