import type { Root } from "./folders.ts";
import { kindOf } from "./formats.ts";

/** Where a song came from, as it is shown on the Import page. */
export const SOURCES = { youtube: "YouTube", music: "YouTube Music", device: "From a device", folder: "Music folder" } as const;
export type Source = keyof typeof SOURCES;

export const sourceOf = (song: { root: Root; path: string; linked: boolean; music: boolean }): Source =>
  (song.linked ? (song.music ? "music" : "youtube") : song.root === "music" ? "folder" : "device");

/** What was brought in: a video of one's own is one file, and one from YouTube lies beside its song. */
export function typeOf(path: string, video: boolean): string {
  const ending = (/\.([^.]+)$/.exec(path)?.[1] ?? "").toUpperCase();
  if (kindOf(path.split("/").pop()!) === "convert") return `${ending} video`;
  return `${video ? "MP4 video, " : ""}${ending} sound`;
}
