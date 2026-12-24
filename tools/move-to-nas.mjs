// Gets the Housetune on this PC ready to move to a NAS: `node tools/move-to-nas.mjs`. It copies, and changes nothing here.
// What it makes is dist/move-to-nas, with two folders to copy into the storage path on the NAS before Housetune starts there the first time:
//   data      the songs, videos, covers and karaoke parts, your password and what else is kept beside the database
//   move-in   the database, which the one on the NAS reads once
// It holds everything of yours, so it belongs on the NAS and nowhere else. dist is never committed.
import { execFile, spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { cp, mkdir, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import { once } from "node:events";
import { finished } from "node:stream/promises";
import { promisify } from "node:util";

const root = path.resolve(import.meta.dirname, "..");
/** Made anew by the one that moves in: who the listeners' side is in the database, and what it may see. */
export const LEFT = ["--no-owner", "--no-privileges", "--no-policies", "--exclude-schema=listen"];

/** `compose`: what comes after `docker compose`, to find the one that moves. */
export async function dump(to, compose = [], options = { cwd: root }) {
  const part = `${to}.part`, file = createWriteStream(part);
  const run = spawn("docker", ["compose", ...compose, "exec", "-T", "db", "pg_dump", "-U", "housetune", ...LEFT, "housetune"], { ...options, stdio: ["ignore", "pipe", "inherit"] });
  run.stdout.pipe(file);
  const [[code]] = await Promise.all([once(run, "close"), finished(file)]);
  if (code) { await rm(part, { force: true }); throw new Error("The database could not be read. Is Housetune running?"); }
  await rename(part, to);
}

if (import.meta.main) {
  const to = path.join(root, "dist", "move-to-nas"), { stdout } = await promisify(execFile)("docker", ["compose", "config", "--format", "json"], { cwd: root });
  const data = JSON.parse(stdout).services.app.volumes.find((v) => v.target === "/data").source;
  if (await stat(to).catch(() => null)) { console.log(`${to} is there already. Move it away or delete it, then start this again.`); process.exit(1); }
  await mkdir(path.join(to, "move-in"), { recursive: true });
  await dump(path.join(to, "move-in", "housetune.sql"));
  await cp(data, path.join(to, "data"), { recursive: true, preserveTimestamps: true, filter: (at) => !/\.part$/.test(at) });
  console.log(`Ready in ${to}. Copy both folders into the storage path on the NAS, then press Deploy there.`);
}
