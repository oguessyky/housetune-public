import { promisify } from "node:util";
import { gunzip } from "node:zlib";
import { isId } from "../../../../../lib/songs.ts";
import { studyFor } from "../../../../../lib/studies.ts";

/** 200 with what was found in the video (lib/scene.ts), 202 while it is being studied (ask again), 404 when there is none. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const cells = isId(id) ? await studyFor(id) : null;
  if (!cells) return new Response(null, { status: 404 });
  if (cells === "waiting") return new Response(null, { status: 202, headers: { "cache-control": "no-store" } });
  return new Response(new Uint8Array(await promisify(gunzip)(cells)), { headers: { "content-type": "application/octet-stream", "cache-control": "private, no-cache" } });
}
