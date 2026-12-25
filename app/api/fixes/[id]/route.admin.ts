import { allFixes, answerFix } from "../../../../lib/fixes.ts";
import { isId } from "../../../../lib/songs.ts";

/** `{"answer": "yes"}` makes these the lyrics, `"done"` says it was put right by hand, `"no"` leaves them as they are. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, answer = ((await request.json().catch(() => null)) as { answer?: unknown } | null)?.answer;
  return isId(id) && (await answerFix(id, answer)) ? Response.json({ fixes: await allFixes() }) : Response.json({ error: "That does not wait for an answer any more." }, { status: 404 });
}
