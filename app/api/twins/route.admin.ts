import { idsIn } from "../../../lib/playlists.ts";
import { notTwins, twins } from "../../../lib/removed.ts";

const now = async () => Response.json(await twins(), { headers: { "cache-control": "no-store" } });

/** Songs that seem to be there twice (D114). */
export const GET = now;

/** `{"ids": [...]}` are different songs, and are not shown together again. */
export async function POST(request: Request) {
  const ids = idsIn(((await request.json().catch(() => null)) as { ids?: unknown } | null)?.ids).slice(0, 50);
  if (ids.length < 2) return Response.json({ error: "Two songs or more." }, { status: 400 });
  await notTwins(ids);
  return now();
}
