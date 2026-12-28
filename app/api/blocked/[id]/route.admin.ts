import { blocks, unblock } from "../../../../lib/block-list.ts";
import { isId } from "../../../../lib/songs.ts";

/** It can be asked for again. */
export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return isId(id) && (await unblock(id)) ? Response.json({ blocked: await blocks() }) : Response.json({ error: "That is not blocked." }, { status: 404 });
}
