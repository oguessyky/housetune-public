import { answer } from "../../../lib/answer.ts";
import { listPlaylists } from "../../../lib/playlists.ts";
import { ADMIN } from "../../../lib/side.ts";

/** Every playlist. A listener does not see one of which they can hear nothing. */
export async function GET(request: Request) {
  const all = await listPlaylists();
  return answer(request, { playlists: ADMIN ? all : all.filter((l) => l.songs) });
}
