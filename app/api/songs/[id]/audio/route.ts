import { sendFile } from "../../../../../lib/send.ts";
import { isId, storedSong } from "../../../../../lib/songs.ts";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return sendFile(request, isId(id) ? await storedSong(id) : undefined);
}
