import { randomUUID } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as NodeStream } from "node:stream/web";
import type { NextRequest } from "next/server";
import { query } from "../../../lib/db.ts";
import { fitVideos } from "../../../lib/films.ts";
import { ROOTS } from "../../../lib/folders.ts";
import { addFile } from "../../../lib/library.ts";
import { readNames } from "../../../lib/names.ts";
import { learnRhythms } from "../../../lib/rhythms.ts";
import { place } from "../../../lib/place.ts";
import { safeName } from "../../../lib/safe-name.ts";
import { check, refuse } from "../../../lib/secret.ts";
import { getSong } from "../../../lib/songs.ts";
import { wantHeard } from "../../../lib/words.ts";

const LARGEST = 2 * 1024 ** 3;
const no = (error: string, status: number) => Response.json({ error }, { status });

/** One song as the request's body, its name in `?name=`. It never replaces a song already there. */
export async function POST(request: NextRequest) {
  const verdict = check(request);   // the proxy leaves this route out
  if (verdict.status !== 200) return refuse(verdict);
  const name = safeName(request.nextUrl.searchParams.get("name") ?? "");
  if (!name) return no("This kind of file cannot be played.", 415);
  if (!request.body) return no("The file is empty.", 400);

  await mkdir(ROOTS.added, { recursive: true });
  const part = path.join(/*turbopackIgnore: true*/ ROOTS.added, `.part-${randomUUID()}`);
  let size = 0;
  try {
    await pipeline(
      Readable.fromWeb(request.body as NodeStream),
      new Transform({
        transform(chunk, _, next) {
          size += chunk.length;
          next(size > LARGEST ? new Error("too large") : null, chunk);
        },
      }),
      createWriteStream(part, { flags: "wx" }));
    if (!size) return no("The file is empty.", 400);

    const saved = await place(part, ROOTS.added, name);
    const { id, problem } = await addFile("added", saved);
    if (problem) {
      await rm(path.join(/*turbopackIgnore: true*/ ROOTS.added, saved), { force: true });
      await query("delete from songs where id = $1", [id]);
      return no("This file could not be read as music.", 422);
    }
    void readNames();
    void learnRhythms();
    void fitVideos();
    void wantHeard([id]);
    return Response.json(await getSong(id), { status: 201 });
  } catch (e) {
    if (size > LARGEST) return no("This file is larger than 2 GB.", 413);
    console.error("upload failed:", e);
    return no("The song could not be saved.", 500);
  } finally {
    await rm(part, { force: true });
  }
}
