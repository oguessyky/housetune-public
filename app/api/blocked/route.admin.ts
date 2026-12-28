import { block, blocks } from "../../../lib/block-list.ts";

export const dynamic = "force-dynamic";
/** Singers and songs that nobody can ask for (D174). */
export const GET = async () => Response.json({ blocked: await blocks() }, { headers: { "cache-control": "no-store" } });
/** `{"kind": "singer", "name": "..."}` or `"song"`. `refused` is how many requests that waited were answered with it. */
export async function POST(request: Request) {
  const refused = await block(await request.json().catch(() => null));
  return refused === null ? Response.json({ error: "Write the name of a singer or a song." }, { status: 400 }) : Response.json({ blocked: await blocks(), refused });
}
