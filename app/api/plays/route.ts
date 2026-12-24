import { addPlay, forgetPlays, knownOf } from "../../../lib/plays.ts";
import { isId } from "../../../lib/songs.ts";

export const dynamic = "force-dynamic";
const who = (request: Request) => request.headers.get("x-housetune-pass") ?? "key";

/** What was learned about whoever asks: from how many songs played, and whom they like most. */
export const GET = async (request: Request) => Response.json(await knownOf(who(request)), { headers: { "cache-control": "no-store" } });

/** `{"song": id, "heard": seconds}`, when a song was left or was over. */
export async function POST(request: Request) {
  const asked = (await request.json().catch(() => null)) as { song?: unknown; heard?: unknown } | null, { song, heard } = asked ?? {};
  if (typeof song !== "string" || !isId(song) || typeof heard !== "number" || !(heard >= 0 && heard < 86400)) return Response.json({ error: "That is not a song and its seconds." }, { status: 400 });
  return (await addPlay(who(request), song, heard)) ? Response.json({ ok: true }) : Response.json({ error: "No such song." }, { status: 404 });
}
/** Forgets everything that whoever asks has played. */
export const DELETE = async (request: Request) => { await forgetPlays(who(request)); return Response.json({ plays: 0, likes: [] }); };
