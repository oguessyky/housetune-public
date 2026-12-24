import { isId } from "../../../../../lib/songs.ts";
import { moveLyrics } from "../../../../../lib/words.ts";

type Context = { params: Promise<{ id: string }> };
const none = () => Response.json({ error: "No such song." }, { status: 404 });

export { GET } from "./read.ts";

/** `{"shift": seconds}`: later when it is more than 0. */
export async function PATCH(request: Request, { params }: Context) {
  const { id } = await params, shift = ((await request.json().catch(() => null)) as { shift?: unknown } | null)?.shift;
  if (typeof shift !== "number" || !(Math.abs(shift) <= 60)) return Response.json({ error: "That is not a number of seconds." }, { status: 400 });
  return isId(id) && (await moveLyrics(id, shift)) ? Response.json({ shift }) : none();
}
