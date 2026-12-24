import type { NextRequest } from "next/server";
import { answer } from "../../../../lib/answer.ts";
import { fromIn } from "../../../../lib/artists.ts";
import { getPlaylist } from "../../../../lib/playlists.ts";
import { isId } from "../../../../lib/songs.ts";

type Context = { params: Promise<{ id: string }> };
const none = () => Response.json({ error: "There is no such playlist." }, { status: 404 });

/** All of it, or with `?from=0` a part that says where the next one starts. */
export async function GET(request: NextRequest, { params }: Context) {
  const { id } = await params, list = isId(id) ? await getPlaylist(id, fromIn(request.nextUrl.searchParams.get("from"))) : null;
  return list ? answer(request, list) : none();
}
