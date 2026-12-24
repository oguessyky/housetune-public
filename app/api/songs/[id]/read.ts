import { getSong, isId } from "../../../../lib/songs.ts";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const song = isId(id) ? await getSong(id) : undefined;
  return song ? Response.json(song) : Response.json({ error: "No such song." }, { status: 404 });
}
