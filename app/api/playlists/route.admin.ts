import { idsIn, makePlaylist, nameIn } from "../../../lib/playlists.ts";

export { GET } from "./read.ts";
export const dynamic = "force-dynamic";

/** `{"name": "...", "ids": [...]}`: a new playlist, with songs in it or without. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { name?: unknown; ids?: unknown } | null, name = nameIn(body?.name);
  if (!name) return Response.json({ error: "A playlist needs a name." }, { status: 400 });
  return Response.json(await makePlaylist(name, idsIn(body?.ids)), { status: 201 });
}
