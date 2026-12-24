import { linkOf, videoId } from "./youtube.ts";

/** What a listener asks for (D11): a YouTube link, or the name of a song. It is never more than a piece of text. */
export function requestIn(text: unknown): { said: string; video: string | null } | null {
  if (typeof text !== "string") return null;
  const said = text.replace(/\p{Cc}+/gu, " ").replace(/ +/g, " ").trim();
  if (!said || said.length > 300) return null;
  const video = videoId(said);
  return { said: video ? linkOf(video) : said, video };
}
