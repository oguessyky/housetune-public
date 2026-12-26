import path from "node:path";

const data = process.env.HOUSETUNE_DATA_DIR ?? "/data";

export type Root = "music" | "added";
/** The host's own folder, which is only ever read, and the app's own (D20). */
export const ROOTS: Record<Root, string> = {
  music: process.env.HOUSETUNE_MUSIC_DIR ?? "/music",
  added: path.join(/*turbopackIgnore: true*/ data, "added"),
};
export const CONVERTED = path.join(/*turbopackIgnore: true*/ data, "converted");
export const COVERS = path.join(/*turbopackIgnore: true*/ data, "covers");
export const convertedFile = (id: string) => path.join(/*turbopackIgnore: true*/ CONVERTED, `${id}.mp3`);
/** The copy with 720 lines of a video that is larger (D159). */
export const smallFilm = (id: string) => path.join(/*turbopackIgnore: true*/ CONVERTED, `${id}.small.mp4`);
export const coverFile = (id: string) => path.join(/*turbopackIgnore: true*/ COVERS, id);
/** The same picture as it is in a list: small, so a page of them is there at once. */
export const smallCover = (id: string) => path.join(/*turbopackIgnore: true*/ COVERS, `${id}.small.jpg`);
/** Where imported songs go, inside the app's own folder. */
export const IMPORTS = "YouTube";
/** Videos of imported songs, fetched only when asked for. Outside the songs' folder: they are not songs. */
export const VIDEOS = path.join(/*turbopackIgnore: true*/ data, "videos");
/** Each song without its singer, and the singer alone, for karaoke. They can always be made again. */
export const PARTS = path.join(/*turbopackIgnore: true*/ data, "parts");
export const partFile = (id: string, what: "band" | "voice") => path.join(/*turbopackIgnore: true*/ PARTS, `${id}.${what}.m4a`);
/** A copy of every playlist, for the same reason. */
export const PLAYLISTS = path.join(/*turbopackIgnore: true*/ data, "playlists.json");
/** A copy of every saved link, beside the songs and apart from the database. */
export const BACKUP = path.join(/*turbopackIgnore: true*/ data, "links.json");
/** What the listening side reads of the app's own: the keys it needs, and none of the others. */
export const LISTENING = path.join(/*turbopackIgnore: true*/ data, "listen");
/** When each person made their key for programs. The keys themselves are not in it. */
export const KEYS = path.join(/*turbopackIgnore: true*/ data, "keys.json");
/** What the listening AI is asked with, when Housetune made that key itself. In a folder of its own: the AI sees nothing beside it. */
export const EARS_KEY = path.join(/*turbopackIgnore: true*/ data, "ears", "key");
/** The admin side's password, scrambled. Without this file a new one is chosen. */
export const ADMIN_PASSWORD = path.join(/*turbopackIgnore: true*/ data, "admin-password.json");
/** What the browsers' passes and those keys are signed with. */
export const SECRET = path.join(/*turbopackIgnore: true*/ data, "secret.key");
