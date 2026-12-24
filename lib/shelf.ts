/** Files that were asked for lately, whole, in memory. A NAS's disk is read once, and can rest while a song plays. */
export class Shelf {
  #most: number;
  #files = new Map<string, { size: number; data: Promise<Buffer> }>();
  held = 0;
  constructor(most: number) { this.#most = most; }

  /** Null for one that would take up more than half of it: that one is better read from the disk in pieces. */
  async get(name: string, size: number, read: () => Promise<Buffer>): Promise<Buffer | null> {
    if (size > this.#most / 2) return null;
    let file = this.#files.get(name);
    if (file) this.#files.delete(name);
    else { file = { size, data: read() }; this.held += size; }
    this.#files.set(name, file);                         // at the end, so the ones not asked for longest come first
    for (const [old, { size }] of this.#files) { if (this.held <= this.#most) break; this.#files.delete(old); this.held -= size; }
    try { return await file.data; } catch (e) {
      if (this.#files.get(name) === file) { this.#files.delete(name); this.held -= size; }
      throw e;
    }
  }
}
