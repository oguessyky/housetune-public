import type { NextRequest } from "next/server";
import { languageOf } from "../../../../../lib/caption.ts";
import { secondOf } from "../../../../../lib/second.ts";
import { isId } from "../../../../../lib/songs.ts";

/** The lines of a song in the language of `?to=`, one for each line that has words, or `{"lines": null}`. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, to = languageOf(request.nextUrl.searchParams.get("to"));
  if (!to || !isId(id)) return Response.json({ error: "Say which song, and one of the languages in the settings." }, { status: 400 });
  try { return Response.json({ lines: await secondOf(id, to) }, { headers: { "cache-control": "no-store" } }); }
  catch (e) { console.warn(`the subtitles of ${id} could not be looked up:`, (e as Error).message.slice(0, 200)); return Response.json({ lines: null }, { headers: { "cache-control": "no-store" } }); }
}
