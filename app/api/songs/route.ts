import type { NextRequest } from "next/server";
import { answer } from "../../../lib/answer.ts";
import { manyIn, searchIn } from "../../../lib/paging.ts";
import { isId, listSongs } from "../../../lib/songs.ts";

/** A page of songs. `after`: the song the page before ended with. `many`: how many, up to 200. */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const after = searchParams.get("after");
  if (after && !isId(after)) return Response.json({ error: "No such place in the list." }, { status: 400 });
  const search = searchIn(searchParams.get("q"));
  return answer(request, await listSongs(search, after, searchParams.get("sort") === "newest" ? "newest" : "artist", manyIn(searchParams.get("many"))));
}
