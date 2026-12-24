import { learnedSoFar } from "../../../lib/placing.ts";

export const dynamic = "force-dynamic";

/** How much the timing of lyrics has learned, and whether that is used. */
export const GET = async () => Response.json(await learnedSoFar(), { headers: { "cache-control": "no-store" } });
