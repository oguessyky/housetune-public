import { letAsk, remove } from "../../../../lib/people.ts";
import { isId } from "../../../../lib/songs.ts";

/** `{"asks": false}`: they may not ask for songs any more. What they asked for before stays (D175). */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, asks = ((await request.json().catch(() => null)) as { asks?: unknown } | null)?.asks;
  if (typeof asks !== "boolean") return Response.json({ error: "Say yes or no." }, { status: 400 });
  return isId(id) && (await letAsk(id, asks)) ? Response.json({ asks }) : Response.json({ error: "There is no such person." }, { status: 404 });
}
/** Removes a person. They are signed out everywhere within seconds. */
export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return isId(id) && (await remove(id)) ? new Response(null, { status: 204 }) : Response.json({ error: "There is no such person." }, { status: 404 });
}
