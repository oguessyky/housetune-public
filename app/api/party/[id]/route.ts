import { hostOf, partyOf, takeOutWish } from "../../../../lib/parties.ts";
import { isId } from "../../../../lib/songs.ts";

/** Takes out what a guest asked for, on the screen. */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, host = hostOf(request);
  if (!isId(id)) return Response.json({ error: "There is no such song in the list." }, { status: 404 });
  await takeOutWish(host, id);
  return Response.json({ party: await partyOf(host) });
}
