import { tokenFor } from "../../../lib/guard.ts";
import { secret } from "../../../lib/secret.ts";

export const dynamic = "force-dynamic";

/** The token the page's calls carry. It fits this browser only, and ends after an hour. */
export function GET(request: Request) {
  return Response.json({ token: tokenFor(secret(), request.headers.get("x-housetune-session") ?? "", Date.now()) }, { headers: { "cache-control": "no-store" } });
}
