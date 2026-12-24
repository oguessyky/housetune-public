import { isId, someSongs } from "../../../../lib/songs.ts";

/** What is known of the songs named in `{"ids": []}`; ones that are gone are left out. */
export async function POST(request: Request) {
  const ids = ((await request.json().catch(() => null)) as { ids?: unknown } | null)?.ids;
  if (!Array.isArray(ids) || ids.length > 1000) return Response.json({ error: "That is not a list of songs." }, { status: 400 });
  return Response.json({ songs: await someSongs(ids.filter((id): id is string => typeof id === "string" && isId(id))) });
}
