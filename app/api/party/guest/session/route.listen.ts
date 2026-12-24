import { tokenFor } from "../../../../../lib/guard.ts";
import { secret } from "../../../../../lib/secret.ts";

export const dynamic = "force-dynamic";

/** The token a guest's calls carry. */
export function GET(request: Request) {
  return Response.json({ token: tokenFor(secret(), request.headers.get("x-housetune-session") ?? "", Date.now()) }, { headers: { "cache-control": "no-store" } });
}
