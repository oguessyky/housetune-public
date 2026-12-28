import { allFixes, answerFix, partToo } from "../../../../lib/fixes.ts";
import { sayAsked } from "../../../../lib/fixes-say.ts";
import { isId } from "../../../../lib/songs.ts";

/** `{"answer": "yes"}` makes these the lyrics, `"done"` says it was put right by hand, `"no"` leaves them as they are. `{"part": {"from": 43, "to": 58.4}}` has this part listened to again as well, before it is answered (D171). */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, body = (await request.json().catch(() => null)) as { answer?: unknown; part?: unknown } | null, answer = body?.answer;
  if (body?.part !== undefined) return sayAsked(isId(id) ? await partToo(id, body.part) : "none");
  return isId(id) && (await answerFix(id, answer)) ? Response.json({ fixes: await allFixes() }) : Response.json({ error: "That does not wait for an answer any more." }, { status: 404 });
}
