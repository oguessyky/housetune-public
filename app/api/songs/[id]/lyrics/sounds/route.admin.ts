import { isId } from "../../../../../../lib/songs.ts";
import { soundingWords } from "../../../../../../lib/words.ts";

/** The lines of a song in Latin letters, the way they sound, by the line as it is written: only Japanese and Chinese ones (D143). */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, sounds = isId(id) ? await soundingWords(id) : undefined;
  return sounds ? Response.json({ sounds }, { headers: { "cache-control": "no-store" } }) : Response.json({ error: "No such song." }, { status: 404 });
}
