import { shorten } from "./safe-name.ts";

const HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be"]);
const ID = /^[\w-]{11}$/;

/** `music` is a link from YouTube Music, or to an artist's own channel: its video would be a still picture. */
export type SavedLink = { id: string; title: string | null; author: string | null; added: string; music?: boolean };

/** The video a link leads to, or null when it is not a link to one YouTube video. */
export function videoId(link: string): string | null {
  let url: URL;
  try { url = new URL(/^https?:\/\//i.test(link) ? link : `https://${link}`); } catch { return null; }
  if (!HOSTS.has(url.hostname)) return null;
  const [, first, second] = url.pathname.split("/");
  const id = url.hostname === "youtu.be" ? first : first === "watch" ? url.searchParams.get("v") : /^(shorts|live|embed)$/.test(first) ? second : null;
  return id && ID.test(id) ? id : null;
}

/** The plain link, without what YouTube adds to follow who shared it. */
export const linkOf = (id: string, music = false) => `https://${music ? "music" : "www"}.youtube.com/watch?v=${id}`;
const isMusic = (link: string) => /^(https?:\/\/)?music\.youtube\.com\//i.test(link);

export function linksIn(text: string): { ids: string[]; unknown: string[]; music: string[] } {
  const ids = new Set<string>(), music = new Set<string>(), unknown = new Set<string>();
  for (const word of text.split(/[\s,;<>"']+/)) {
    if (!/^https?:\/\/|^([\w-]+\.)*youtu(be\.com|\.be)\//i.test(word)) continue;
    const id = videoId(word);
    if (id) { ids.add(id); if (isMusic(word)) music.add(id); } else unknown.add(word.slice(0, 200));
  }
  return { ids: [...ids], unknown: [...unknown], music: [...music] };
}

/** YouTube Music names an artist's own channel "Artist - Topic". */
export const authorOf = (channel: string) => channel.trim().replace(/ - Topic$/, "").trim();

/** The video's id is in the file's name, so the links can be found again from the files alone. */
export function fileNameFor(link: { id: string; title: string; author: string | null }, ending = "m4a"): string {
  const name = [link.author, link.title].filter(Boolean).join(" - ")
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, "_").replace(/^[.\s]+/, "");
  return `${shorten(name, 200).trim() || "Song"} [${link.id}].${ending}`;
}

export const idInName = (name: string) => / \[([\w-]{11})\]\.[^.]+$/.exec(name)?.[1] ?? null;

export function writeBackup(links: SavedLink[]): string {
  return JSON.stringify({ housetune: "links", version: 1,
    links: links.map(({ id, title, author, added, music }) => ({ url: linkOf(id, music), title, author, added })) }, null, 2) + "\n";
}

export function readBackup(text: string): SavedLink[] {
  const file = JSON.parse(text.replace(/^\uFEFF/, ""));
  if (file?.housetune !== "links" || file.version !== 1 || !Array.isArray(file.links))
    throw new Error("This is not a Housetune links file.");
  const words = (value: unknown) => (typeof value === "string" ? value.replaceAll("\u0000", "").trim().slice(0, 500) || null : null);
  return file.links.flatMap((l: Record<string, unknown> | null) => {
    const id = typeof l?.url === "string" ? videoId(l.url) : null;
    if (!id) return [];
    const when = typeof l!.added === "string" ? Date.parse(l!.added) : NaN;
    return [{ id, music: isMusic(l!.url as string), title: words(l!.title), author: words(l!.author), added: new Date(Number.isNaN(when) ? Date.now() : when).toISOString() }];
  });
}

/** A singer's channel says what it is in the language it is asked in. */
export const singerOf = (channel: string) => channel.replace(/\s+[-–]\s+(Topic|主題|主题|トピック|주제)\s*$/, "").trim();

/** Asks YouTube's public lookup. "gone": it has no public details. Null: no answer, ask again later. */
export async function lookUp(id: string, ask: typeof fetch = fetch): Promise<{ title: string; author: string; music: boolean } | "gone" | null> {
  const url = new URL(process.env.HOUSETUNE_YOUTUBE_LOOKUP ?? "https://www.youtube.com/oembed");
  url.searchParams.set("format", "json");
  url.searchParams.set("url", linkOf(id));
  try {
    const answer = await ask(url, { signal: AbortSignal.timeout(10_000) });
    if ([400, 401, 403, 404].includes(answer.status)) return "gone";
    if (!answer.ok) return null;
    const { title, author_name } = (await answer.json()) as { title?: unknown; author_name?: unknown };
    return typeof title === "string" ? { title: title.trim(), author: authorOf(typeof author_name === "string" ? author_name : ""), music: / - Topic\s*$/.test(String(author_name)) } : null;
  } catch {
    return null;
  }
}
