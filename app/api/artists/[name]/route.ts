import type { NextRequest } from "next/server";
import { answer } from "../../../../lib/answer.ts";
import { fromIn, songsOf } from "../../../../lib/artists.ts";

/** One artist with all their songs, or with `?from=0` a part of them that says where the next one starts. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ name: string }> }) {
  const name = (await params).name.replaceAll("\u0000", "").slice(0, 500), found = await songsOf(name, fromIn(request.nextUrl.searchParams.get("from")));
  return found.count ? answer(request, { name, ...found }) : Response.json({ error: "There is no such artist here." }, { status: 404 });
}
