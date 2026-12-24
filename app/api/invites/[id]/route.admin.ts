import { takeBack } from "../../../../lib/people.ts";
import { isId } from "../../../../lib/songs.ts";

/** Takes an invite back: its link stops working. */
export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return isId(id) && (await takeBack(id)) ? new Response(null, { status: 204 }) : Response.json({ error: "There is no such invite." }, { status: 404 });
}
