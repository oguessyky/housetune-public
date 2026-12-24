import { changePlaylist, idsIn, nameIn, removePlaylist } from "../../../../lib/playlists.ts";
import { isId } from "../../../../lib/songs.ts";

type Context = { params: Promise<{ id: string }> };
const none = () => Response.json({ error: "There is no such playlist." }, { status: 404 });

export { GET } from "./read.ts";

/** `{"name": "..."}` renames it; `{"order": [...]}` puts its songs in that order. */
export async function PATCH(request: Request, { params }: Context) {
  const { id } = await params, body = (await request.json().catch(() => null)) as { name?: unknown; order?: unknown } | null;
  if (body && "name" in body && !nameIn(body.name)) return Response.json({ error: "A playlist needs a name." }, { status: 400 });
  return isId(id) && (await changePlaylist(id, nameIn(body?.name), Array.isArray(body?.order) ? idsIn(body.order) : null)) ? Response.json({ ok: true }) : none();
}

export async function DELETE(_: Request, { params }: Context) {
  const { id } = await params;
  return isId(id) && (await removePlaylist(id)) ? new Response(null, { status: 204 }) : none();
}
