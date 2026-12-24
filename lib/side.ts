// Housetune is built twice from the same files (D8, D83): once for the admin, once for the people the admin invites. A file
// named `*.admin.ts` is only in the first and one named `*.listen.ts` only in the second, so what is the admin's is not there
// for listeners at all.
export type SideName = "admin" | "listen";

/** The side this build is for. Set when it is built, and written into it. */
export const SIDE: SideName = process.env.HOUSETUNE_SIDE === "listen" ? "listen" : "admin";
export const ADMIN = SIDE === "admin";
/** What a page or call may be named to be in it. */
export const extensionsOf = (side: SideName) => [`${side}.tsx`, `${side}.ts`, "tsx", "ts"];
