import { idsIn } from "../../../lib/playlists.ts";
import { listening, wantHeard } from "../../../lib/words.ts";

export const dynamic = "force-dynamic";

/** How far the listening AI is: `waiting` were asked for, `left` have not been listened to at all. */
export const GET = async () => Response.json(await listening());

/** `{"ids": [...]}` are listened to; without them, every song that has not been. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { ids?: unknown } | null;
  await wantHeard(Array.isArray(body?.ids) ? idsIn(body.ids) : null);
  return Response.json(await listening(), { status: 202 });
}
