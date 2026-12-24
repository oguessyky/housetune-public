import { isId } from "../../../../../lib/songs.ts";
import { foundWords, lyricsOf, moveLyrics, ownWords } from "../../../../../lib/words.ts";

type Context = { params: Promise<{ id: string }> };
const none = () => Response.json({ error: "No such song." }, { status: 404 });

export { GET } from "./read.ts";

const SAYS = { unclear: ["There are no words in that, or far too many.", 400], none: ["No such song.", 404] } as const;
/** `{"text": "..."}`: the words the admin wrote, with times or without (D113). */
export async function PUT(request: Request, { params }: Context) {
  const { id } = await params, text = ((await request.json().catch(() => null)) as { text?: unknown } | null)?.text;
  const is = !isId(id) ? "none" : typeof text === "string" ? await ownWords(id, text) : "unclear";
  return is === "kept" ? Response.json(await lyricsOf(id)) : Response.json({ error: SAYS[is][0] }, { status: SAYS[is][1] });
}

/** Back to the ones that were found. */
export async function DELETE(_: Request, { params }: Context) {
  const { id } = await params;
  if (!isId(id)) return none();
  await foundWords(id);
  const lyrics = await lyricsOf(id);
  return lyrics ? Response.json(lyrics) : none();
}

/** `{"shift": seconds}`: later when it is more than 0. */
export async function PATCH(request: Request, { params }: Context) {
  const { id } = await params, shift = ((await request.json().catch(() => null)) as { shift?: unknown } | null)?.shift;
  if (typeof shift !== "number" || !(Math.abs(shift) <= 60)) return Response.json({ error: "That is not a number of seconds." }, { status: 400 });
  return isId(id) && (await moveLyrics(id, shift)) ? Response.json({ shift }) : none();
}
