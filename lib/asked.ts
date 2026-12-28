import { linkOf, videoId } from "./youtube.ts";

/** What a listener asks for (D11): a YouTube link, or the name of a song. It is never more than a piece of text. `named`: what was written beside a link (D174). */
export function requestIn(text: unknown): { said: string; video: string | null; named?: string } | null {
  if (typeof text !== "string") return null;
  const said = text.replace(/\p{Cc}+/gu, " ").replace(/ +/g, " ").trim();
  if (!said || said.length > 300) return null;
  const words = said.split(" "), i = words.findIndex((w) => videoId(w)), video = i < 0 ? null : videoId(words[i]);
  if (!video) return { said, video };
  const named = words.filter((_, k) => k !== i).join(" ").replace(/^[^\p{L}\p{N}(「『《"]+|[\s\-–—:|]+$/gu, "");
  return { said: linkOf(video), video, ...(named && { named }) };
}
