import { setNames } from "../../../../lib/own-names.ts";
import { removeSong } from "../../../../lib/removed.ts";
import { getSong, isId } from "../../../../lib/songs.ts";
import { renamed } from "../../../../lib/words.ts";

export { GET } from "./read.ts";

/** Gives a song other names than its file has. The file itself is not changed. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, asked = (await request.json().catch(() => null)) as { title?: unknown; artist?: unknown } | null;
  const [title, artist] = [asked?.title, asked?.artist].map((v) => (typeof v === "string" ? v.replaceAll("\u0000", "").replace(/\s+/g, " ").trim() : null));
  if (!title || artist === null || title.length > 300 || artist.length > 300) return Response.json({ error: "A song needs a name." }, { status: 400 });
  if (!isId(id) || !(await getSong(id)) || !(await setNames(id, { title, artist }, "hand"))) return Response.json({ error: "No such song." }, { status: 404 });
  await renamed(id);
  return Response.json(await getSong(id));
}

/** Takes a song out of the music (D114). Its file stays until it is deleted for good. */
export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return isId(id) && (await removeSong(id)) ? new Response(null, { status: 204 }) : Response.json({ error: "No such song." }, { status: 404 });
}
