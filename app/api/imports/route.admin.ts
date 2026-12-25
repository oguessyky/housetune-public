import type { NextRequest } from "next/server";
import { answer } from "../../../lib/answer.ts";
import { manyIn, searchIn } from "../../../lib/paging.ts";
import { isId } from "../../../lib/songs.ts";
import { imports } from "../../../lib/imports.ts";
import { SOURCES, type Source } from "../../../lib/source.ts";

export const dynamic = "force-dynamic";

/** What was brought in, newest first, and how much of it from where. `?from=youtube` shows one source only, `?from=unsynced` those whose lyrics are not synced yet, `&q=` what a search finds, `&after=` the page after a song. */
export async function GET(request: NextRequest) {
  const asked = request.nextUrl.searchParams, from = asked.get("from"), after = asked.get("after");
  if (after && !isId(after)) return Response.json({ error: "No such place in the list." }, { status: 400 });
  return answer(request, await imports(from === "unsynced" || (from && Object.hasOwn(SOURCES, from)) ? (from as Source | "unsynced") : null, after, manyIn(asked.get("many")), searchIn(asked.get("q"))));
}
