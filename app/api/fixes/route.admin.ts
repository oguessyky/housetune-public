import { allFixes } from "../../../lib/fixes.ts";

export const dynamic = "force-dynamic";
/** Lyrics that invited people suggest, and what they say is wrong: what waits first. */
export const GET = async () => Response.json({ fixes: await allFixes() }, { headers: { "cache-control": "no-store" } });
