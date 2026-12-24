import { ears } from "../../../../../lib/ears.ts";
import { partsState } from "../../../../../lib/parts.ts";
import { isId } from "../../../../../lib/songs.ts";
import { wantHeard } from "../../../../../lib/words.ts";

/** Whether this song can be sung without its singer: 200 when it can, 202 while it is made ready, 404 when it cannot. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, state = isId(id) ? await partsState(id) : "none";
  if (state === "unknown" && ears()) { await wantHeard([id]); return Response.json({ parts: "waiting" }, { status: 202 }); }
  return Response.json({ parts: state === "here" ? "here" : "none" }, { status: state === "here" ? 200 : 404 });
}
