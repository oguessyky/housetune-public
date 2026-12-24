import type { NextRequest } from "next/server";
import { songsFor } from "../../../../../lib/parties.ts";

/** Songs to ask for, by name or by sound. Their names, and nothing to play them with. */
export const GET = async (request: NextRequest) => Response.json({ songs: await songsFor(request.headers.get("x-housetune-pass")!, (request.nextUrl.searchParams.get("q") ?? "").replaceAll("\u0000", "").slice(0, 200)) }, { headers: { "cache-control": "no-store" } });
