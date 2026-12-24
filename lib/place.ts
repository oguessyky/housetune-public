import { rename, stat } from "node:fs/promises";
import path from "node:path";

let turn: Promise<unknown> = Promise.resolve();

/** Gives a finished upload its name, or the next free one; never replaces a song. One at a time. */
export function place(part: string, folder: string, name: string): Promise<string> {
  const mine = turn.then(async () => {
    const { name: base, ext } = path.parse(name);
    for (let n = 1; n < 1000; n++) {
      const free = n === 1 ? name : `${base} (${n})${ext}`, to = path.join(/*turbopackIgnore: true*/ folder, free);
      if (await stat(to).then(() => true, (e) => { if (e.code === "ENOENT") return false; throw e; })) continue;
      await rename(part, to);
      return free;
    }
    throw new Error("too many songs with this name");
  });
  turn = mine.catch(() => {});
  return mine;
}
