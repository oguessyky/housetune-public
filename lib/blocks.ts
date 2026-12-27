import type { Shelf } from "./shelf.ts";

// A large file in blocks (D162). A player asks for a video in many small pieces, and a hard disk that serves others too moves its head for each of them. So it is read 8 MB at a time, and
// the next block before anybody asks for it: some 20 seconds of a usual video are in memory by then.

export const BLOCK = 8 * 1024 * 1024;
export type ReadAt = (from: number, much: number) => Promise<Buffer>;

/** The bytes `from` to `to` of a file, both of them included. */
export async function* inBlocks(shelf: Shelf, name: string, size: number, from: number, to: number, read: ReadAt): AsyncGenerator<Uint8Array> {
  const block = async (n: number) => { const at = n * BLOCK, much = Math.min(BLOCK, size - at); return (await shelf.get(`${name} ${n}`, much, () => read(at, much))) ?? read(at, much); };
  for (let n = Math.floor(from / BLOCK); n * BLOCK <= to; n++) {
    const data = await block(n), at = n * BLOCK;
    if (data.length !== Math.min(BLOCK, size - at)) throw new Error("the file is shorter than it was");
    if (at + BLOCK < size) void block(n + 1).catch(() => { /* told of when somebody asks for it */ });
    yield data.subarray(Math.max(0, from - at), Math.min(data.length, to - at + 1));
  }
}
