import { createGzip } from "node:zlib";
import { Readable } from "node:stream";
import { query } from "./db.ts";

// One file with what was heard in each song and when its lines are sung, so the way lyrics are found and timed can be made better on another computer (D160). It holds the songs' names and words, and nothing of any person.

/** All that is said of a song in it. */
export const HOLDS = ["id", "title", "artist", "duration", "video", "says", "heard", "sung", "subtitles", "lyrics", "placed", "own"] as const;
const PAGE = 10;
/** The next songs with what is known of each, in the order of their ids. */
export const learnedAfter = (after: string | null) => query<Record<(typeof HOLDS)[number], unknown>>(`select s.id, s.title, s.artist, s.duration, k.video_id as video, k.says,
    (select json_agg(json_build_object('by', h.by, 'version', h.version, 'language', h.language, 'words', h.words)) from heard h where h.song_id = s.id) as heard,
    (select p.sung from parts p where p.song_id = s.id and p.there) as sung,
    (select json_agg(json_build_object('language', t.language, 'lines', t.lines)) from subtitles t where t.song_id = s.id) as subtitles,
    (select json_build_object('source', l.source, 'raw', l.raw, 'found_by', l.found_by, 'shift', l.shift, 'unsure', l.unsure, 'gap', l.gap) from lyrics l where l.song_id = s.id) as lyrics,
    (select json_build_object('told', p.told, 'raw', p.raw, 'before', p.before, 'placed_by', p.placed_by, 'own', p.own, 'whole', p.whole) from placed p where p.song_id = s.id) as placed,
    (select o.raw from own_lyrics o where o.song_id = s.id) as own
  from songs s left join lateral (select l.video_id, l.says from links l where l.song_id = s.id limit 1) k on true
  where not s.missing and s.problem is null and ($1::uuid is null or s.id > $1) order by s.id limit ${PAGE}`, [after]);

/** The file, made while it is sent: one line of JSON for each song, pressed together. */
export function asFile<Song>(next: (after: string | null) => Promise<Song[]>, idOf: (song: Song) => string, version: string): AsyncIterable<Uint8Array> & Readable {
  async function* lines() {
    yield `${JSON.stringify({ what: "What Housetune heard in its songs", version, made: new Date().toISOString() })}\n`;
    for (let after: string | null = null; ;) {
      const songs = await next(after);
      if (!songs.length) return;
      for (const song of songs) yield `${JSON.stringify(song)}\n`;
      after = idOf(songs.at(-1)!);
    }
  }
  const from = Readable.from(lines()), pressed = createGzip();
  from.on("error", (e) => pressed.destroy(e));
  return from.pipe(pressed);
}
