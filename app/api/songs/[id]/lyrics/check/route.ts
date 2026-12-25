import { isId } from "../../../../../../lib/songs.ts";
import { checkedWords } from "../../../../../../lib/words.ts";

/** A song's lyrics for the page where they are edited: each line beside what was heard there, and where one lacks (D143). */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, is = isId(id) ? await checkedWords(id) : undefined;
  return is ? Response.json(is, { headers: { "cache-control": "no-store" } }) : Response.json({ error: "No such song." }, { status: 404 });
}
