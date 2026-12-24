import { isId } from "../../../../../lib/songs.ts";
import { lyricsOf } from "../../../../../lib/words.ts";

type Context = { params: Promise<{ id: string }> };
const none = () => Response.json({ error: "No such song." }, { status: 404 });

/** `looking` is there while better ones are being looked for, and `listening` while the AI has yet to time them: ask again. */
export async function GET(_: Request, { params }: Context) {
  const { id } = await params, lyrics = isId(id) ? await lyricsOf(id) : undefined;
  return lyrics ? Response.json(lyrics, { headers: { "cache-control": "no-store" } }) : none();
}
