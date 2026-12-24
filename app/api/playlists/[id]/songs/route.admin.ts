import type { NextRequest } from "next/server";
import { addToPlaylist, idsIn, takeFromPlaylist } from "../../../../../lib/playlists.ts";
import { isId } from "../../../../../lib/songs.ts";

type Context = { params: Promise<{ id: string }> };

/** `{"ids": [...]}` are added at the end. */
export async function POST(request: Request, { params }: Context) {
  const { id } = await params, body = (await request.json().catch(() => null)) as { ids?: unknown } | null;
  const added = isId(id) ? await addToPlaylist(id, idsIn(body?.ids)) : null;
  return added === null ? Response.json({ error: "There is no such playlist." }, { status: 404 }) : Response.json({ added });
}

export async function DELETE(request: NextRequest, { params }: Context) {
  const { id } = await params, song = request.nextUrl.searchParams.get("song") ?? "";
  if (isId(id) && isId(song)) await takeFromPlaylist(id, song);
  return new Response(null, { status: 204 });
}
