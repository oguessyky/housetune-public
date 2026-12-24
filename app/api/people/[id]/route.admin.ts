import { remove } from "../../../../lib/people.ts";
import { isId } from "../../../../lib/songs.ts";

/** Removes a person. They are signed out everywhere within seconds. */
export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return isId(id) && (await remove(id)) ? new Response(null, { status: 204 }) : Response.json({ error: "There is no such person." }, { status: 404 });
}
