import { importWanted } from "../../../../lib/importer.ts";
import { wantLinks, wantVideos } from "../../../../lib/links.ts";

/** `{"ids": [...]}` imports those; `{"ids": null}` everything that is not here yet.
 *  With `"sound": true` a YouTube video is left where it is, and only its sound comes.
 *  `{"ids": [...], "video": true}` fetches the videos of songs that are here. */
export async function POST(request: Request) {
  const { ids, video, sound } = (await request.json().catch(() => ({}))) as { ids?: unknown; video?: unknown; sound?: unknown };
  if ((ids !== null || video === true) && !(Array.isArray(ids) && ids.every((i) => typeof i === "string")))
    return Response.json({ error: "Say which links to import." }, { status: 400 });
  if (video === true) await wantVideos(ids as string[]); else await wantLinks(ids as string[] | null, sound === true);
  void importWanted();
  return new Response(null, { status: 202 });
}
