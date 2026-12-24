import type { NextRequest } from "next/server";
import { answer } from "../../../lib/answer.ts";
import { addLinks, listLinks } from "../../../lib/links.ts";
import { MOST, manyIn, searchIn } from "../../../lib/paging.ts";

export const dynamic = "force-dynamic";

/** `?only=coming`: those that are not in the music yet, a page at a time; `&after=` a link, `&many=` how many, `&q=` what a search finds. */
export async function GET(request: NextRequest) {
  const asked = request.nextUrl.searchParams, coming = asked.get("only") === "coming";
  return answer(request, await listLinks({ coming, after: asked.get("after"), search: searchIn(asked.get("q")), many: coming || asked.has("many") ? manyIn(asked.get("many")) : MOST }));
}

export async function POST(request: Request) {
  const text = await request.text();
  if (text.length > 8e6) return Response.json({ error: "This is too much at once." }, { status: 413 });
  try {
    return Response.json(await addLinks(text));
  } catch (e) {
    if (e instanceof SyntaxError || /not a Housetune links file/.test((e as Error).message))
      return Response.json({ error: "This is not a Housetune links file, or it is damaged." }, { status: 422 });
    throw e;
  }
}
