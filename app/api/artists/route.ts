import type { NextRequest } from "next/server";
import { answer } from "../../../lib/answer.ts";
import { listArtists } from "../../../lib/artists.ts";
import { manyIn } from "../../../lib/paging.ts";

export const dynamic = "force-dynamic";
/** A page of artists. `q`: whose name has that in it. `after`: the name the page before ended with. */
export async function GET(request: NextRequest) {
  const asked = request.nextUrl.searchParams, text = (name: string) => asked.get(name)?.replaceAll("\u0000", "").slice(0, 500) ?? null;
  return answer(request, await listArtists(text("q") ?? "", text("after"), manyIn(asked.get("many"))));
}
