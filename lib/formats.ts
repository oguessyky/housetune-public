const PLAY: Record<string, string> = {
  mp3: "audio/mpeg", flac: "audio/flac", m4a: "audio/mp4", aac: "audio/aac",
  ogg: "audio/ogg", oga: "audio/ogg", opus: "audio/ogg", wav: "audio/wav",
};
const CONVERT: Record<string, string> = {      // a .mov is an MP4 in all that a browser looks at
  mp4: "video/mp4", m4v: "video/mp4", mov: "video/mp4", mkv: "video/x-matroska", webm: "video/webm",
};
export const ACCEPT = [...Object.keys(PLAY), ...Object.keys(CONVERT)].map((e) => `.${e}`).join(",");

const extension = (name: string) => /[^.].*\.([^.]+)$/.exec(name)?.[1].toLowerCase() ?? "";

/** "play": a browser plays it as it is. "convert": video, played as audio only (D5). */
export function kindOf(name: string): "play" | "convert" | null {
  if (name.startsWith(".")) return null;
  const ext = extension(name);
  return Object.hasOwn(PLAY, ext) ? "play" : Object.hasOwn(CONVERT, ext) ? "convert" : null;
}

export const mimeOf = (name: string) => PLAY[extension(name)] ?? "audio/mpeg";
export const videoMimeOf = (name: string) => CONVERT[extension(name)] ?? "video/mp4";

export function titleFromName(name: string): { artist: string; title: string } {
  const base = name.replace(/\.[^.]+$/, "").trim();
  const [, artist, title] = /^(.+?) - (.+)$/.exec(base) ?? [];
  return title ? { artist: artist.trim(), title: title.trim() } : { artist: "", title: base };
}
