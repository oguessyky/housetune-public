import { linksNow } from "../../../../lib/links.ts";

export const dynamic = "force-dynamic";
/** Whether something is being imported, and whether anything changed. */
export const GET = async () => Response.json(await linksNow(), { headers: { "cache-control": "no-store" } });
