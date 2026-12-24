import { importWanted } from "../../../../lib/importer.ts";
import { addLinks, wantLinks } from "../../../../lib/links.ts";
import { allRequests, refuseRequest, take } from "../../../../lib/requests.ts";
import { isId } from "../../../../lib/songs.ts";
import { linkOf } from "../../../../lib/youtube.ts";

/** `{"answer": "yes"}` fetches it, from its own link or from `"link"`; `{"answer": "no"}` does not. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, asked = (await request.json().catch(() => null)) as { answer?: unknown; link?: unknown } | null;
  if (!isId(id)) return Response.json({ error: "There is no such request." }, { status: 404 });
  if (asked?.answer === "yes") {
    const video = await take(id, asked.link);
    if (!video) return Response.json({ error: "Paste the YouTube link of the song first." }, { status: 400 });
    await addLinks(linkOf(video));
    await wantLinks([video]);
    void importWanted();
  } else if (asked?.answer !== "no" || !(await refuseRequest(id))) return Response.json({ error: "There is no such request." }, { status: 404 });
  return Response.json({ requests: await allRequests() });
}
