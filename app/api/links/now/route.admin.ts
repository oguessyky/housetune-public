import { linksNow } from "../../../../lib/links.ts";
import { syncedNow } from "../../../../lib/words.ts";

export const dynamic = "force-dynamic";
/** Whether something is being imported, whether lyrics are being synced, and whether anything changed. */
export const GET = async () => Response.json(Object.assign({}, ...(await Promise.all([linksNow(), syncedNow()]))), { headers: { "cache-control": "no-store" } });
