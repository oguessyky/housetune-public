import { idsIn } from "../../../lib/playlists.ts";
import { deleteForGood, putBack, removedSongs } from "../../../lib/removed.ts";

const now = async () => Response.json({ songs: await removedSongs() }, { headers: { "cache-control": "no-store" } });
const asked = async (request: Request) => idsIn(((await request.json().catch(() => null)) as { ids?: unknown } | null)?.ids);

/** The songs that were taken out and can be put back. */
export const GET = now;

/** `{"ids": [...]}` are put back. */
export async function POST(request: Request) { await putBack(await asked(request)); return now(); }

/** `{"ids": [...]}`: the files of these are deleted for good, where they are Housetune's own. */
export async function DELETE(request: Request) {
  try { await deleteForGood(await asked(request)); } catch (e) {
    console.error("a file could not be deleted:", e);
    return Response.json({ error: "A file could not be deleted. The others may be gone." }, { status: 500 });
  }
  return now();
}
