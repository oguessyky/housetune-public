import { execFile } from "node:child_process";
import { rename, stat } from "node:fs/promises";
import { promisify } from "node:util";
import { query } from "./db.ts";
import { coverFile, smallCover } from "./folders.ts";
import { ADMIN } from "./side.ts";

// A cover is often 100 KB, and a list shows it at the size of a stamp. The small one is made when it is first asked for.
const SIZE = 192, AT_ONCE = 3;
type Kept = { making: Map<string, Promise<boolean>>; busy: number; wait: (() => void)[] };
const holder = globalThis as typeof globalThis & { housetuneCovers?: Kept };
const kept = (): Kept => (holder.housetuneCovers ??= { making: new Map(), busy: 0, wait: [] });
const changed = async (file: string) => (await stat(/*turbopackIgnore: true*/ file).catch(() => null))?.mtimeMs ?? 0;

async function make(id: string): Promise<boolean> {
  const k = kept(), full = coverFile(id), small = smallCover(id), part = `${small}.part`;
  if ((await changed(small)) > (await changed(full))) return true;
  if (k.busy >= AT_ONCE) await new Promise<void>((go) => k.wait.push(go)); else k.busy++;
  try {
    await promisify(execFile)("ffmpeg", ["-v", "error", "-nostdin", "-y", "-i", full, "-frames:v", "1", "-vf", `scale=${SIZE}:${SIZE}:force_original_aspect_ratio=increase,crop=${SIZE}:${SIZE}`, "-q:v", "5", "-f", "mjpeg", part], { timeout: 20_000 });
    await rename(/*turbopackIgnore: true*/ part, /*turbopackIgnore: true*/ small);
    return true;
  } catch (e) {
    console.warn(`the small cover of ${id} could not be made:`, (e as Error).message.slice(0, 200));
    return false;                                   // the whole one is shown instead
  } finally {
    const next = k.wait.shift();
    if (next) next(); else k.busy--;
  }
}

/** A song's cover as a small picture; null when it can only be shown whole. */
export async function smallOf(id: string): Promise<{ file: string; mime: string } | null> {
  if (!ADMIN) return (await changed(smallCover(id))) ? { file: smallCover(id), mime: "image/jpeg" } : null;
  const { making } = kept();
  let job = making.get(id);
  if (!job) { job = make(id).finally(() => making.delete(id)); making.set(id, job); }
  return (await job) ? { file: smallCover(id), mime: "image/jpeg" } : null;
}
/** Makes the ones that are missing, one by one: the listening side only looks at them. */
export async function smallCovers(): Promise<void> {
  for (const { id } of await query<{ id: string }>("select id from songs where cover_type is not null and not missing")) await smallOf(id);
}
