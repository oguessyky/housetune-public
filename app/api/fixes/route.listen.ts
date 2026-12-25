import { fixesOf } from "../../../lib/fixes.ts";

export const dynamic = "force-dynamic";
/** What one sent in about lyrics, with the answers. */
export const GET = async (request: Request) => Response.json({ fixes: await fixesOf(request.headers.get("x-housetune-pass")!) }, { headers: { "cache-control": "no-store" } });
