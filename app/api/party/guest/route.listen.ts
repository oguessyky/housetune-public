import { PARTY, cookieFor } from "../../../../lib/door.ts";
import { askAtParty, atParty, leaveParty } from "../../../../lib/parties.ts";
import { MOST_WISHES } from "../../../../lib/party.ts";
import { isId } from "../../../../lib/songs.ts";

export const dynamic = "force-dynamic";
const me = (request: Request) => request.headers.get("x-housetune-pass")!;
const list = async (id: string) => Response.json(await atParty(id), { headers: { "cache-control": "no-store" } });

/** What is sung, and what comes. */
export const GET = (request: Request) => list(me(request));
/** `{"song": id}`: asks for a song. */
export async function POST(request: Request) {
  const song = ((await request.json().catch(() => null)) as { song?: unknown } | null)?.song, said = typeof song === "string" && isId(song) ? await askAtParty(me(request), song) : "gone";
  if (said === "sent") return list(me(request));
  return Response.json({ error: { gone: "That song is not here any more.", again: "That one is in the list already.", many: `You have ${MOST_WISHES} songs waiting. Take one back, or sing first.` }[said] }, { status: said === "gone" ? 404 : 409 });
}
/** Leaves the party, and takes one's songs along. */
export async function DELETE(request: Request) {
  await leaveParty(me(request));
  return Response.json({ ok: true }, { headers: { "set-cookie": cookieFor("", request.headers, PARTY) } });
}
