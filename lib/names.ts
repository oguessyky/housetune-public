import { spawn } from "node:child_process";
import path from "node:path";
import { calmly } from "./calm.ts";
import { query } from "./db.ts";
import { READ_BY } from "./read-by.ts";

const SCRIPT = path.join(/*turbopackIgnore: true*/ process.env.HOUSETUNE_TOOLS ?? path.join(/*turbopackIgnore: true*/ process.cwd(), "lib"), "read-names.ts");
const holder = globalThis as typeof globalThis & { housetuneNames?: { running: boolean; again: boolean } };

/** Reads the names of songs that have not been read yet, so they are found by how they sound. */
export async function readNames(): Promise<void> {
  const k = (holder.housetuneNames ??= { running: false, again: false });
  if (k.running) { k.again = true; return; }
  k.running = true;
  try {
    do {
      k.again = false;
      // names in Latin letters only are found as they are written
      await query(`update songs set readings = '', read_by = $1 where read_by < $1 and title || artist || album !~ '[^\\x01-\\x7f]'`, [READ_BY]);
      for (;;) {
        const songs = await query<{ id: string; names: string[] }>(
          "select id, array[title, artist, album] as names from songs where read_by < $1 limit 1000", [READ_BY]);
        if (!songs.length) break;
        const read = JSON.parse(await ask(JSON.stringify(songs))) as { id: string; readings: string }[];
        // a song whose names changed meanwhile is read again, because its read_by went back to 0
        await query(`update songs s set readings = r.readings, read_by = $4 from unnest($1::uuid[], $2::text[], $3::text[]) as r (id, readings, names)
           where s.id = r.id and array[s.title, s.artist, s.album]::text = r.names::text[]::text`,
          [read.map((r) => r.id), read.map((r) => r.readings), songs.map((s) => array(s.names)), READ_BY]);
      }
    } while (k.again);
  } catch (e) {
    console.error("reading names stopped:", e);
  } finally {
    k.running = false;
  }
}

const array = (names: string[]) => `{${names.map((n) => `"${n.replace(/[\\"]/g, "\\$&")}"`).join(",")}}`;

/** The lines of a song the way they sound, in Latin letters; "" for those that are in them already. */
export const soundsOf = async (lines: string[], language: string): Promise<string[]> => JSON.parse(await ask(JSON.stringify({ language, lines }))) as string[];

function ask(text: string): Promise<string> {
  return new Promise((done, fail) => {
    const run = spawn(...calmly(process.execPath, [SCRIPT]), { stdio: ["pipe", "pipe", "pipe"], timeout: 5 * 60_000 });
    const out: Buffer[] = [];
    let errors = "";
    run.stdout.on("data", (d) => out.push(d));
    run.stderr.on("data", (d) => { errors = (errors + d).slice(-1000); });
    run.on("error", fail);
    run.on("close", (code) => (code === 0 ? done(Buffer.concat(out).toString()) : fail(new Error(errors || `stopped (${code})`))));
    run.stdin.on("error", () => {}).end(text);
  });
}
