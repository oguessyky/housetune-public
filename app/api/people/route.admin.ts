import { everyone } from "../../../lib/people.ts";
import { waitingFixes } from "../../../lib/fixes.ts";
import { shareImports, sharing, waitingRequests } from "../../../lib/requests.ts";
import { listenAddress } from "../../../lib/secret.ts";

export const dynamic = "force-dynamic";

/** Everything about invited people: who they are, open invites, what they hear, and where their side is. */
export async function GET() {
  const [{ people, invites }, heard, songs, lyrics] = await Promise.all([everyone(), sharing(), waitingRequests(), waitingFixes()]), waiting = songs + lyrics, reports = lyrics;
  return Response.json({ people, invites, ...heard, waiting, reports, ...listenAddress() }, { headers: { "cache-control": "no-store" } });
}
/** `{"imports": true}`: invited people hear songs from YouTube too. */
export async function PATCH(request: Request) {
  const imports = ((await request.json().catch(() => null)) as { imports?: unknown } | null)?.imports;
  if (typeof imports !== "boolean") return Response.json({ error: "Say yes or no." }, { status: 400 });
  await shareImports(imports);
  return GET();
}
