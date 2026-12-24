import { atParty, takeBackWish } from "../../../../../lib/parties.ts";

/** Takes back what one asked for oneself. */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = request.headers.get("x-housetune-pass")!;
  await takeBackWish(me, (await params).id);
  return Response.json(await atParty(me));
}
