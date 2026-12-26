import { Readable } from "node:stream";
import { asFile, learnedAfter } from "../../../../lib/learned-copy.ts";

export const dynamic = "force-dynamic";

/** What was heard in every song, as one file to keep. */
export async function GET() {
  const file = asFile(learnedAfter, (s) => String(s.id), process.env.HOUSETUNE_VERSION ?? "");
  return new Response(Readable.toWeb(file) as ReadableStream, { headers: {
    "content-type": "application/gzip", "cache-control": "no-store",
    "content-disposition": `attachment; filename="housetune-heard-${new Date().toISOString().slice(0, 10)}.jsonl.gz"` } });
}
