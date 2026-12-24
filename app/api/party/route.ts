import { endParty, hostOf as who, partyOf, putInOrder, singNow, startParty } from "../../../lib/parties.ts";
import { listenAddress } from "../../../lib/secret.ts";
import { isId } from "../../../lib/songs.ts";

export const dynamic = "force-dynamic";
const now = async (host: string) => Response.json({ party: await partyOf(host), ...listenAddress() }, { headers: { "cache-control": "no-store" } });

/** The party on this screen: its code, who is there, and what they asked for in turn. */
export const GET = (request: Request) => now(who(request));
export async function POST(request: Request) { await startParty(who(request)); return now(who(request)); }
/** `{"now": wish or null}`: what is sung, with `"again": true` when the one before is not over. `{"order": [wishes]}`: what was moved on the screen. */
export async function PATCH(request: Request) {
  const asked = (await request.json().catch(() => null)) as { now?: unknown; again?: unknown; order?: unknown } | null, host = who(request);
  if (asked && (asked.now === null || (typeof asked.now === "string" && isId(asked.now)))) await singNow(host, asked.now, asked.again === true);
  else if (Array.isArray(asked?.order) && asked.order.length <= 400 && asked.order.every((id) => typeof id === "string" && isId(id))) await putInOrder(host, asked.order as string[]);
  else return Response.json({ error: "That is not a change to a party." }, { status: 400 });
  return now(host);
}
export async function DELETE(request: Request) { await endParty(who(request)); return now(who(request)); }
