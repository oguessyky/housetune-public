import { open, readFile, stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { inBlocks, type ReadAt } from "./blocks.ts";
import { fresh, parseRange, tagOf } from "./range.ts";
import { Shelf } from "./shelf.ts";

// Songs, their parts and covers are kept by the browser, which asks only whether they are still the same, and lately
// played ones are kept in memory here (D56). A video is read in large blocks, the next one ahead of who watches it (D162).

const MB = 1024 * 1024, KEEP = Math.max(16, Number(process.env.HOUSETUNE_CACHE_MB) || 256) * MB, WHOLE = 16 * MB, LOOKED = 60_000;
type Kept = { shelf: Shelf; seen: Map<string, { size: number; changed: number; at: number }> };
const holder = globalThis as typeof globalThis & { housetuneShelf?: Kept };
const kept = () => (holder.housetuneShelf ??= { shelf: new Shelf(KEEP), seen: new Map() });

/** Which version of a file there is. It is looked at once a minute at most, so a song in memory does not wake the disk. */
async function look(file: string) {
  const { seen } = kept(), before = seen.get(file);
  if (before && Date.now() - before.at < LOOKED) return before;
  const info = await stat(/*turbopackIgnore: true*/ file).catch(() => null);
  if (!info?.size) { seen.delete(file); return null; }
  const now = { size: info.size, changed: info.mtimeMs, at: Date.now() };
  if (seen.size > 5000) seen.clear();
  seen.set(file, now);
  return now;
}

/** Reads a part of a file in one go. */
const partsOf = (file: string): ReadAt => async (from, much) => {
  const at = await open(/*turbopackIgnore: true*/ file);
  try { const data = Buffer.allocUnsafeSlow(much), { bytesRead } = await at.read(data, 0, much, from); return data.subarray(0, bytesRead); } finally { await at.close(); }
};

/** Sends a song, a video or a picture, whole or from any place in it. */
export async function sendFile(request: Request, what: { file: string; mime: string } | undefined): Promise<Response> {
  const info = what && (await look(what.file));
  if (!what || !info) return new Response(null, { status: 404 });
  const { size, changed } = info, tag = tagOf(size, changed), { same, ranged } = fresh(request.headers, tag);
  // the address stays when the file changes, so it may be kept for a day and is then asked about
  const headers = { "content-type": what.mime, "accept-ranges": "bytes", etag: tag, "last-modified": new Date(changed).toUTCString(), "cache-control": "private, max-age=86400, stale-while-revalidate=604800" };
  if (same) return new Response(null, { status: 304, headers });

  const range = ranged ? parseRange(request.headers.get("range"), size) : null;
  if (range === "bad") return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
  const { start, end } = range ?? { start: 0, end: size - 1 };
  let body: BodyInit;
  const whole = size > WHOLE ? null : await kept().shelf.get(`${what.file} ${tag}`, size, () => readFile(/*turbopackIgnore: true*/ what.file)).catch(() => null);
  if (whole && whole.length === size) body = new Uint8Array(whole.buffer as ArrayBuffer, whole.byteOffset + start, end - start + 1);
  else {
    const file = Readable.from(inBlocks(kept().shelf, `${what.file} ${tag}`, size, start, end, partsOf(what.file)), { highWaterMark: 1 });
    file.on("error", () => { kept().seen.delete(what.file); });
    request.signal.addEventListener("abort", () => file.destroy());
    body = Readable.toWeb(file) as ReadableStream;
  }
  return new Response(body, { status: range ? 206 : 200, headers: { ...headers, "content-length": String(end - start + 1), ...(range && { "content-range": `bytes ${start}-${end}/${size}` }) } });
}
