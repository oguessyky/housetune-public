import { alreadyIn, secondsFor, type Language, type Subtitle } from "./caption.ts";
import { subtitlesOf } from "./captions.ts";
import { query } from "./db.ts";
import { parseLyrics } from "./lrc.ts";
import { ADMIN } from "./side.ts";
import { lyricsOf } from "./words.ts";

/** A song's lines in another language, one for each line that has words; null when nobody wrote any (D60).
 *  They come from the subtitles of its own video, and are asked for once. */
export async function secondOf(id: string, to: Language): Promise<(string | null)[] | null> {
  const lyrics = await lyricsOf(id), lines = lyrics?.raw ? parseLyrics(lyrics.raw).timed : null;
  if (!lines) return null;
  const [song] = await query<{ video: string | null; sung: string | null; asked: boolean; subs: Subtitle[] | null }>(
    `select (select video_id from links k where k.song_id = s.id limit 1) as video, (select language from heard h where h.song_id = s.id and h.by = 'ears') as sung,
            t.song_id is not null as asked, t.lines as subs from songs s left join subtitles t on t.song_id = s.id and t.language = $2 where s.id = $1`, [id, to.id]);
  if (!song || alreadyIn(to.id, song.sung)) return null;
  let { subs } = song;
  if (!song.asked) {
    if (!ADMIN || !song.video || process.env.HOUSETUNE_LYRICS_ONLINE === "off") return null;
    subs = await subtitlesOf(song.video, to);
    await query("insert into subtitles (song_id, language, lines) values ($1, $2, $3) on conflict do nothing", [id, to.id, subs.length ? JSON.stringify(subs) : null]);
  }
  return subs?.length ? secondsFor(lines, subs) : null;
}
