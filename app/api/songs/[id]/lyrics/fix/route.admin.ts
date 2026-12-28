import { askAgain } from "../../../../../../lib/fixes.ts";
import { sayAsked } from "../../../../../../lib/fixes-say.ts";
import { isId } from "../../../../../../lib/songs.ts";

/** `{"part": {"from": 43, "to": 58.4}}`: the admin wants this part of the song listened to again, and `"to": null` is up to its end (D171). What is found waits under Reports. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, body = (await request.json().catch(() => null)) as { part?: unknown } | null;
  return sayAsked(isId(id) ? await askAgain(id, body?.part) : "none");
}
