import type { NextRequest } from "next/server";
import { smallOf } from "../../../../../lib/covers.ts";
import { coverFile } from "../../../../../lib/folders.ts";
import { sendFile } from "../../../../../lib/send.ts";
import { isId, storedSong } from "../../../../../lib/songs.ts";

/** A song's cover. `?small`: as it is in a list. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, song = isId(id) ? await storedSong(id) : undefined;
  if (!song?.coverType) return sendFile(request, undefined);
  return sendFile(request, (request.nextUrl.searchParams.has("small") && (await smallOf(id))) || { file: coverFile(id), mime: song.coverType });
}
