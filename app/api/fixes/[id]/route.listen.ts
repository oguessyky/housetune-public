import { fixesOf, takeBack } from "../../../../lib/fixes.ts";
import { isId } from "../../../../lib/songs.ts";

/** Takes back what one sent in, while it waits. */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = request.headers.get("x-housetune-pass")!, { id } = await params;
  if (isId(id)) await takeBack(me, id);
  return Response.json({ fixes: await fixesOf(me) });
}
