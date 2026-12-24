import { isId } from "../../../lib/songs.ts";
import { share } from "../../../lib/shares.ts";

/** `{"song": id, "at": seconds}` gives `{"code"}` for a link that names neither. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { song?: unknown; at?: unknown } | null, at = body?.at ?? 0;
  if (typeof body?.song !== "string" || !isId(body.song) || typeof at !== "number" || !(at >= 0 && at < 1e6))
    return Response.json({ error: "There is no such song." }, { status: 400 });
  const code = await share(body.song, at);
  return code ? Response.json({ code }) : Response.json({ error: "There is no such song." }, { status: 404 });
}
