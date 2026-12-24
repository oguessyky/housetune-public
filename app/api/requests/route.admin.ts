import { allRequests } from "../../../lib/requests.ts";

export const dynamic = "force-dynamic";
/** What listeners asked for: what waits first, then the latest answers. */
export const GET = async () => Response.json({ requests: await allRequests() }, { headers: { "cache-control": "no-store" } });
