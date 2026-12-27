/** What is told again and again, and written down only now and then: once nothing new comes for a while, and else once in a longer one. A hard disk is to read the music meanwhile (D162). */
export class Notes<T> {
  #kept = new Map<string, { note: T; since: number | null; timer?: ReturnType<typeof setTimeout> }>();
  #write: (who: string, note: T) => Promise<unknown>; #calm: number; #most: number;
  constructor(write: (who: string, note: T) => Promise<unknown>, { calm, most }: { calm: number; most: number }) { this.#write = write; this.#calm = calm; this.#most = most; }
  get(who: string): T | undefined { return this.#kept.get(who)?.note; }
  put(who: string, note: T): void {
    const had = this.#kept.get(who), now = Date.now(), since = had?.since ?? now;      // `since`: from when on something is not written yet
    clearTimeout(had?.timer);
    const timer = setTimeout(() => { const k = this.#kept.get(who); if (!k) return; k.since = null; void this.#write(who, k.note).catch((e: Error) => console.warn("a place in a song could not be kept:", e.message.slice(0, 200))); }, Math.max(0, Math.min(this.#calm, since + this.#most - now)));
    timer.unref?.();
    this.#kept.set(who, { note, since, timer });
  }
  forget(who: string): void { clearTimeout(this.#kept.get(who)?.timer); this.#kept.delete(who); }
}
