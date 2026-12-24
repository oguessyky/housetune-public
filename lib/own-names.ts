import { spawn } from "node:child_process";
import { align, type Heard } from "./align.ts";
import { query } from "./db.ts";
import { parseLyrics } from "./lrc.ts";
import { linkOf, singerOf } from "./youtube.ts";

// Record companies give YouTube translated names. A song keeps the name it is known by where it is sung (D55), and one
// that a listener wrote themselves is never changed.

const LETTERS: Record<string, RegExp> = { zh: /\p{Script=Han}/u, ja: /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u, ko: /\p{Script=Hangul}/u };
const ASKED_IN: Record<string, string> = { zh: "zh-TW", ja: "ja", ko: "ko" };
type Names = { title: string; artist: string };

export const translated = ({ title, artist }: Names, language: string | null) => !!language && Object.hasOwn(LETTERS, language) && !LETTERS[language].test(title + artist);

/** The song's own names; null when they cannot be told. `ask` is what YouTube says in the song's language. */
export async function ownNames(song: Names & { duration: number | null }, language: string, heard: Heard[], ask: () => Promise<Names | null>, get: typeof fetch = fetch): Promise<Names | null> {
  const theirs = await ask(), own = LETTERS[language];
  if (!theirs || !own.test(theirs.title + theirs.artist)) return null;
  if (own.test(theirs.title)) return { title: theirs.title, artist: own.test(theirs.artist) ? theirs.artist : song.artist };
  const url = new URL("https://lrclib.net/api/search");
  url.searchParams.set("q", theirs.artist);
  const answer = await get(url, { headers: { "user-agent": "self-hosted-music-player" }, signal: AbortSignal.timeout(10_000) });
  if (!answer.ok) throw new Error(`lrclib said ${answer.status}`);
  const all = (await answer.json()) as { trackName?: string; duration?: number; syncedLyrics?: string | null }[];
  let title: string | null = null, most = 0.4;
  for (const { trackName, duration, syncedLyrics } of Array.isArray(all) ? all : []) {
    if (!trackName || !own.test(trackName) || !syncedLyrics || !song.duration || Math.abs((duration ?? 0) - song.duration) > 4) continue;
    const timed = parseLyrics(syncedLyrics).timed?.filter((l) => l.text) ?? [], fit = timed.length ? (align(timed, heard, song.duration) ?? []).filter((l) => l.words).length / timed.length : 0;
    if (fit > most) { most = fit; title = trackName.trim(); }
  }
  return { title: title ?? song.title, artist: theirs.artist };
}

/** What YouTube calls a video, asked in a language. Only the names come over. */
export const namesOf = (video: string, language: string) => new Promise<Names | null>((done) => {
  const run = spawn(/*turbopackIgnore: true*/ process.env.HOUSETUNE_YTDLP ?? "yt-dlp", ["--ignore-config", "--no-playlist", "--no-warnings", "--quiet", "--js-runtimes", "node", "--skip-download",
    "--extractor-args", `youtube:lang=${ASKED_IN[language]}`, "--print", "%(.{title,uploader})j", "--", linkOf(video)], { stdio: ["ignore", "pipe", "ignore"], timeout: 60_000 });
  let out = "";
  run.stdout.on("data", (d) => { out = (out + d).slice(-4000); });
  run.on("error", () => done(null));
  run.on("close", () => {
    try {
      const { title, uploader } = JSON.parse(out.trim().split("\n").pop()!);
      done(typeof title === "string" && typeof uploader === "string" ? { title: title.trim(), artist: singerOf(uploader) } : null);
    } catch { done(null); }
  });
});

/** Looks for them once. True when the song has another name now, so its lyrics are looked for again under it. */
export async function findOwnNames(id: string, video: string | null, language: string | null, heard: Heard[]): Promise<boolean> {
  const [song] = await query<Names & { duration: number | null; music: boolean; known: boolean }>(
    `select title, artist, duration, exists (select from links l where l.song_id = songs.id and l.music) as music,
            exists (select from own_names n where n.song_id = songs.id) as known from songs where id = $1`, [id]);
  if (!song || song.known || !song.music || !video || !translated(song, language)) return false;
  const own = await ownNames(song, language!, heard, () => namesOf(video, language!));
  await setNames(id, own ?? { title: song.title, artist: song.artist }, "found");
  return !!own && (own.title !== song.title || own.artist !== song.artist);
}

/** A song's names from now on, whatever its file says. The ones in the file still find it. */
export async function setNames(id: string, { title, artist }: Names, by: "hand" | "found"): Promise<boolean> {
  const done = await query(`insert into own_names (song_id, title, artist, by) select id, $2, $3, $4 from songs where id = $1
     on conflict (song_id) do update set title = $2, artist = $3, by = $4 returning 1`, [id, title, artist, by]);
  if (done.length) await useNames(id);
  return done.length > 0;
}

/** Puts them in place of what was read from the file; lib/library.ts asks for it each time a file is read. */
export const useNames = (id: string) => query(
  `update songs s set title = n.title, artist = n.artist, read_by = 0, also = case when s.also = '' then s.title || ' ' || s.artist else s.also end
     from own_names n where n.song_id = s.id and s.id = $1 and (s.title, s.artist) is distinct from (n.title, n.artist)`, [id]);
