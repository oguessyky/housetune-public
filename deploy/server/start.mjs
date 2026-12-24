// How Housetune starts, on a PC and on a NAS. On a PC it is not root, and this only starts it. On a NAS Docker makes the folders, which
// then belong to root, and songs that were copied there belong to whoever copied them. So there it starts as root, takes over its own
// folders, reads the database's password, and then stops being root for good, before it answers anybody (D94).
import { lchownSync, lstatSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const NODE = 1000;

/** Everything in a folder, and the folder itself, that belongs to someone else. A link is looked at and not followed. */
export function* notOwn(at, uid) {
  const is = lstatSync(at, { throwIfNoEntry: false });
  if (!is) return;
  if (is.uid !== uid) yield at;
  if (is.isDirectory()) for (const name of readdirSync(at)) yield* notOwn(path.join(at, name), uid);
}
/** Besides its own group, that of the music folder: on a NAS often only that one may read it. Never root's. */
export const groupsFor = (music) => [...new Set([NODE, music?.gid || NODE])];
export function databaseAt(address, password) {
  const url = new URL(address), word = password.trim();
  if (!word) throw new Error("the database's password file is empty");
  url.password = encodeURIComponent(word);
  return url.href;
}

if (import.meta.main) {
  if (process.getuid() === 0) {
    const file = process.env.HOUSETUNE_DATABASE_PASSWORD_FILE;
    if (file) process.env.DATABASE_URL = databaseAt(process.env.DATABASE_URL, readFileSync(file, "utf8"));
    if (process.env.HOUSETUNE_SIDE !== "listen") {      // the listeners' side only reads, and may change nothing
      let some = 0;
      for (const at of notOwn("/data", NODE)) { lchownSync(at, NODE, lstatSync(at).gid); some++; }
      if (some) console.log(`took over ${some} files and folders in the data folder`);
    }
    process.setgroups(groupsFor(statSync("/music", { throwIfNoEntry: false })));
    process.setgid(NODE);
    process.setuid(NODE);
    process.env.HOME = "/home/node";
    if (process.getuid() === 0) throw new Error("still root");
  }
  await import(pathToFileURL(path.join(import.meta.dirname, "server.js")).href);
}
