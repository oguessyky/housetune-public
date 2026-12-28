import { readFile } from "node:fs/promises";
import path from "node:path";
import { pausesIn, type Pause } from "./breaks.ts";
import { checked, type Checked } from "./check.ts";
import type { Prepared, Preparing, Step } from "./preparing.ts";
import { align, asOne, filled, timePlain, toLrc, together, withWords, type By, type Heard } from "./align.ts";
import type { Subtitle } from "./caption.ts";
import { captionsOf, describedBy, subtitlesOf } from "./captions.ts";
import { query } from "./db.ts";
import { believed, ears, earsNow, EARS_PARTS, EARS_VERSION, hintFrom, listenTo, maybeIn, partsHeard, placeIn, readIn, soundOf, withParts, type Where } from "./ears.ts";
import { ROOTS, type Root } from "./folders.ts";
import { certain, parseLyrics, type Line } from "./lrc.ts";
import { alongside, helpers } from "./helper.ts";
import { byHand } from "./own-lyrics.ts";
import { findOwnNames } from "./own-names.ts";
import { readNames, soundsOf } from "./names.ts";
import { asHeard, fresh, fuller, partsBetween, partsFor, rangesOf, replaced, retimed, wordsOnly } from "./recheck.ts";
import { changedIn, type Part } from "./fix.ts";
import { rowsOf, textOf } from "./edit-lines.ts";
import { keepSung, makeParts, partOf, partsState, sungOf } from "./parts.ts";
import { learnStarts, placeSong, placedAs } from "./placing.ts";
import { PLACED_BY } from "./timing.ts";
import { sungIn } from "./voice.ts";
import { fromTheBack, shareOut } from "./lanes.ts";
import { FOUND_BY, findLyrics, wordsIn, type FoundLyrics } from "./lyrics.ts";
import { givenBy } from "./described.ts";
import { writtenIn, type Seen } from "./pictured.ts";
import { ADMIN } from "./side.ts";
import { getSong, storedSong, videoOf, type Song } from "./songs.ts";
import { versionsOf } from "./versions.ts";

type Words = (Heard & By & { line?: number })[];
type Details = { id: string; root: Root; path: string; title: string; artist: string; album: string; duration: number | null; embedded_lyrics: string | null; own: string | null;
  source: FoundLyrics["source"] | null; raw: string | null; found_by: number | null; ears: number | null; shift: number | null; video_id: string | null; heard: boolean; listen: boolean; unsure: boolean; gap: boolean };
export type Shown = { source: FoundLyrics["source"] | "unknown"; raw: string | null; shift: number; pauses?: Pause[]; looking?: true; listening?: true };
type Kept = { looks: Map<string, Promise<void>>; running: boolean; again: boolean; next: string[]; away: boolean; placing: Set<string>; tried: Set<string>; /** The songs that were asked for parts in another language since the start. */ asked: Set<string>; /** What is done with each song that is worked on, and whether another computer does it. */ now: Map<string, { step: Step; elsewhere: boolean }> };
const holder = globalThis as typeof globalThis & { housetuneWords?: Kept };
const kept = (): Kept => (holder.housetuneWords ??= { looks: new Map(), running: false, again: false, next: [], away: false, placing: new Set(), tried: new Set(), asked: new Set(), now: new Map() });
/** Says what is done with a song now, for whoever looks. */
const atStep = (id: string, step: Step, where: Where) => kept().now.set(id, { step, elsewhere: !!where.elsewhere });
const online = () => ADMIN && process.env.HOUSETUNE_LYRICS_ONLINE !== "off";

const read = async (id: string) => (await query<Details>(
  `select s.id, s.root, s.path, s.title, s.artist, s.album, s.duration, s.embedded_lyrics, s.listen, (select o.raw from own_lyrics o where o.song_id = s.id) as own, l.source, l.raw, l.found_by, l.ears, l.shift, coalesce(l.unsure, false) as unsure, coalesce(l.gap, false) as gap,
          (select video_id from links k where k.song_id = s.id limit 1) as video_id,
          exists (select from heard h where h.song_id = s.id and h.by = 'ears' and h.version >= ${EARS_VERSION}) as heard
     from songs s left join lyrics l on l.song_id = s.id and (l.source <> 'none' or l.checked_at > now() - interval '30 days')
    where s.id = $1 and not s.missing`, [id]))[0];
/** What goes before all that is found: the admin's own words, else the ones in the song's file. */
const inFile = async (song: Details): Promise<FoundLyrics | null> => song.own ? { source: "own", raw: song.own } : findLyrics(song, { embedded: song.embedded_lyrics, online: false,
  sidecar: await readFile(path.join(/*turbopackIgnore: true*/ ROOTS[song.root], song.path.replace(/\.[^.]+$/, ".lrc")), "utf8").catch(() => null) });
const settled = (song: Details) => (song.found_by ?? 0) >= FOUND_BY && (!song.heard || (song.ears ?? 0) >= EARS_VERSION);

/** A song's lyrics as far as they are known. Better ones are looked for once, when it is first opened.
 *  `before`: as they were before the AI said when their words are sung. */
export async function lyricsOf(id: string, before = false): Promise<Shown | undefined> {
  const shown = await wordsOf(id, before), lines = shown?.raw && !before ? parseLyrics(shown.raw).timed : null;
  return shown && (lines ? { ...shown, pauses: pausesIn(lines, await sungOf(id)) } : shown);      // so a page knows ahead when nobody sings
}
async function wordsOf(id: string, before: boolean): Promise<Shown | undefined> {
  let song = await read(id);
  if (!song) return undefined;
  if (ears() && !song.heard) await wantHeard([id]);
  const listening = !!ears() && !song.heard && !kept().away && { listening: true as const };

  const file = await inFile(song);       // read from the file each time, so an edit shows
  if (file?.raw) {
    const heard = song.heard ? await heardIn(id) : [], timed = heard.length ? parseLyrics(file.raw).timed : null;
    const better = !heard.length ? null : timed ? withWords(timed, heard, song.duration) : timePlain(file.raw, heard, song.duration, await sungOf(id));
    const raw = better ? toLrc(better) : file.raw;
    const at = before ? null : await placedAs(id, raw);
    return { source: file.source, raw: at?.raw || raw, shift: song.shift ?? 0, ...listening, ...(!before && !at && await wantPlaced(song)) };
  }

  let looking = false;
  if (!settled(song) && online()) {
    looking = await Promise.race([lookFor(song).then(() => false), new Promise<boolean>((r) => setTimeout(() => r(true), 1500))]);
    if (!looking) song = (await read(id)) ?? song;
  }
  const at = before || !song.raw ? null : await placedAs(id, song.raw);
  return { source: song.source ?? "unknown", raw: at?.raw || (song.raw && !before ? certain(song.raw) : song.raw), shift: song.shift ?? 0, ...(looking && { looking: true as const }), ...listening,
    ...(!before && !looking && song.raw && song.source !== "heard" && !at && await wantPlaced(song)) };
}

/** Looks for a song's lyrics, once at a time; one that failed is tried again after a minute. */
function lookFor(song: Details): Promise<void> {
  const { looks } = kept(), name = `${song.id} ${song.heard}`;
  let job = looks.get(name);
  if (!job) { job = look(song).finally(() => setTimeout(() => looks.delete(name), 60_000).unref()); looks.set(name, job); }
  return job;
}

/** Looks everywhere for the lyrics that fit best to what was heard. */
/** `published`: without what its video says. */
const seek = (song: Details, heard: () => Promise<Words>, again: () => Promise<Heard[] | null>, published = false) => findLyrics(song, { embedded: null, sidecar: null, online: true, heard, again, sung: () => sungOf(song.id), versions: () => ofVersions(song),
  ...(!published && { said: () => saidOf(song), subtitles: () => ownSubtitles(song), pictured: () => inPicture(song.id) }) });
async function look(song: Details): Promise<void> {
  try {
    const heard = async (): Promise<Words> => { if (song.video_id) await captioned(song.id, song.video_id); return heardIn(song.id); };
    const found = online() ? await seek(song, heard, () => heardAgain(song.id)) : null;
    // the listener's own shift stays only as long as the lyrics are the ones that were shifted
    if (found) await query(
      `insert into lyrics (song_id, source, raw, found_by, ears, unsure, gap) values ($1, $2, $3, $4, $5, $6, $7)
       on conflict (song_id) do update set source = $2, raw = $3, found_by = $4, ears = $5, unsure = $6, gap = $7, checked_at = now(), shift = case when lyrics.raw = $3 then lyrics.shift else 0 end`,
      [song.id, found.source, found.raw, FOUND_BY, song.heard ? EARS_VERSION : 0, !!found.unsure, !!found.gap]);
  } catch (e) {
    console.warn(`lyrics of ${song.id} could not be looked for:`, (e as Error).message);
  }
}

// ---- what was heard, by YouTube and by the listening AI

const keep = (id: string, by: "captions" | "ears" | "again", version: number, language: string | null, words: Words | null) => query(
  `insert into heard (song_id, by, version, language, words) select id, $2, $3, $4, $5 from songs where id = $1
   on conflict (song_id, by) do update set version = $3, language = $4, words = $5, made_at = now()`, [id, by, version, language, words && JSON.stringify(words)]);

async function heardIn(id: string): Promise<Words> {
  const rows = await query<{ by: string; language: string | null; words: Words | null; title: string }>("select by, language, words, title from heard join songs on songs.id = song_id where song_id = $1", [id]);
  const [ai, tube] = ["ears", "captions"].map((by) => rows.find((r) => r.by === by)), captions = tube?.words ?? [];
  return together(ai?.words ?? [], believed(captions.map((w) => w.text).join(" "), ai?.language ?? null, tube?.title ?? "") ? captions.map((w) => ({ ...w, by: "captions" as const })) : []);
}
/** What was heard the second time, with the music around the singer; null when nobody listened again yet. */
const heardAgain = async (id: string): Promise<Heard[] | null> => { const [row] = await query<{ words: Heard[] | null }>("select words from heard where song_id = $1 and by = 'again'", [id]); return row ? row.words ?? [] : null; };
/** What a song is mostly sung in, as the AI is asked for it. */
const asHint = (language: string | null | undefined) => { const is = language === "yue" ? "zh" : language ?? ""; return ["ja", "zh", "ko"].includes(is) ? is : "latin"; };
/** Listens once to a song with a long part that nothing explains: it may go on in another language there (D142). */
async function hearParts(id: string, file: string, where: Where): Promise<"other" | "nothing" | "away"> {
  const [first] = await query<{ version: number; language: string | null; words: Words | null }>("select version, language, words from heard where song_id = $1 and by = 'ears'", [id]);
  if (!first?.words || first.version >= EARS_PARTS || kept().asked.has(id)) return "nothing";
  atStep(id, "again", where);
  const told = await soundOf(file).then((sound) => partsHeard(sound, asHint(first.language), where), () => "failed" as const);
  if (told === "away") return "away";
  kept().asked.add(id);
  if (told === "failed") return "nothing";                         // a computer that helps may be older: it is asked again after the next start
  await keep(id, "ears", EARS_PARTS, first.language, withParts(first.words, told));
  if (!told.others.length) return "nothing";
  await query("delete from heard where song_id = $1 and by = 'again'", [id]);      // the second listener did not know of them either
  return "other";
}
/** Listens to a song a second time, once, when some of its words only one listener heard. */
async function listenAgain(song: Details, file: string, where: Where): Promise<"heard" | "away"> {
  atStep(song.id, "again", where);
  const [first] = await query<{ version: number; language: string | null }>("select version, language from heard where song_id = $1 and by = 'ears'", [song.id]), is = first?.language === "yue" ? "zh" : first?.language ?? "";
  const sound = await soundOf(file).catch(() => null), told = sound ? await listenTo(sound, asHint(is), where) : "failed";
  const parts = sound && typeof told === "object" && first?.version >= EARS_PARTS ? await partsHeard(sound, asHint(is), where) : null;
  if (told === "away" || parts === "away") return "away";
  await keep(song.id, "again", EARS_VERSION, is, typeof told === "object" ? (parts && typeof parts === "object" ? withParts(told.words, parts) : told.words) : null);
  return "heard";
}

async function captioned(id: string, video: string): Promise<void> {
  if ((await query("select from heard where song_id = $1 and by = 'captions'", [id])).length) return;
  await keep(id, "captions", 1, null, await captionsOf(video));
}

/** What stands below its video, asked for once. A video that is gone has none. */
async function saidOf({ id, video_id }: Details): Promise<string | null> {
  if (!video_id) return null;
  const [link] = await query<{ says: string | null }>("select says from links where video_id = $1", [video_id]);
  if (link && link.says !== null) return link.says;
  try {
    const says = (await describedBy(video_id)).slice(0, 20_000);
    await query("update links set says = $2 where video_id = $1", [video_id, says]);
    return says;
  } catch (e) { console.warn(`what stands below the video of ${id} could not be read:`, (e as Error).message.slice(0, 200)); return null; }
}

/** The subtitles that people wrote for its video in the language that is sung, as lines; asked for once, when that is known. */
async function ownSubtitles({ id, video_id }: Details): Promise<Line[] | null> {
  const [told] = await query<{ language: string | null }>("select language from heard where song_id = $1 and by = 'ears'", [id]), language = told?.language === "yue" ? "zh" : told?.language;
  if (!video_id || !language || !/^[a-z]{2,3}$/.test(language)) return null;
  const [kept] = await query<{ lines: Subtitle[] | null }>("select lines from subtitles where song_id = $1 and language = $2", [id, language]);
  let subs = kept?.lines ?? null;
  if (!kept) try {
    subs = await subtitlesOf(video_id, { asked: [`${language}.*`] });
    await query("insert into subtitles (song_id, language, lines) values ($1, $2, $3) on conflict do nothing", [id, language, subs.length ? JSON.stringify(subs) : null]);
  } catch (e) { console.warn(`the subtitles of ${id} could not be read:`, (e as Error).message.slice(0, 200)); }
  return subs?.length ? subs.map((s) => ({ time: s.from, text: s.text })) : null;
}

const inVideo = async (id: string) => (await query<{ language: string | null; seen: Seen | null }>(
  "select h.language, p.lines as seen from subtitles p join heard h on h.song_id = p.song_id and h.by = 'ears' where p.song_id = $1 and p.language = 'picture'", [id]))[0];
/** What is drawn into its video in the language that is sung, as lines. */
async function inPicture(id: string): Promise<(Line & { parts?: string[] })[] | null> {
  const row = await inVideo(id), lines = row?.seen && row.language ? writtenIn(row.seen, row.language) : [];
  return lines.length ? lines.map(({ from, ...l }) => ({ time: from, text: l.text, parts: l.parts })) : null;
}
/** Whether published lyrics are for this very recording: its video gave some of them, or they only fit it as a whole. Then no line is left out for not being understood. */
async function forThis(song: Details, raw: string): Promise<boolean> {
  const lines = parseLyrics(raw).timed ?? [];
  if (givenBy(lines, await inPicture(song.id)) || givenBy(lines, await ownSubtitles(song))) return true;
  const heard = await heardIn(song.id);
  return !align(lines, heard, song.duration, await sungOf(song.id)) && !!asOne(lines, heard);
}
/** What somebody wrote for the other versions of a song that are here: the admin first, then whoever published it. */
async function ofVersions(song: Details): Promise<Line[][]> {
  const all = await query<{ id: string; title: string; artist: string }>(`select s.id, s.title, s.artist from songs s left join lyrics l on l.song_id = s.id where not s.missing and s.id <> $1
     and (l.source in ('file', 'lrclib', 'video') and l.raw is not null or exists (select from own_lyrics o where o.song_id = s.id))`, [song.id]), these = versionsOf(song, all).map((s) => s.id);
  if (!these.length) return [];
  const rows = await query<{ raw: string }>("select coalesce(o.raw, l.raw) as raw from songs s left join lyrics l on l.song_id = s.id left join own_lyrics o on o.song_id = s.id where s.id = any($1)", [these]);
  return rows.flatMap(({ raw }) => { const lines = parseLyrics(raw).timed?.filter((l) => l.text).map(({ time, text }) => ({ time, text })); return lines?.length ? [lines] : []; });
}
/** The words of a song are written now, so its versions whose words were only heard are looked at again. */
async function tellVersions(song: Details): Promise<void> {
  const all = await query<{ id: string; title: string; artist: string }>(`select s.id, s.title, s.artist from songs s join lyrics l on l.song_id = s.id where not s.missing and s.problem is null and s.id <> $1
     and l.source in ('heard', 'none') and not exists (select from own_lyrics o where o.song_id = s.id)`, [song.id]), these = versionsOf(song, all).map((s) => s.id);
  if (!these.length) return;
  await query("update lyrics set found_by = 0 where song_id = any($1)", [these]); kept().looks.clear();
  await query("update songs set listen = true where id = any($1)", [these]);
}
/** Has its video read, once. */
async function readVideo(id: string, where: Where): Promise<"read" | "nothing" | "away"> {
  if (await inVideo(id)) return "nothing";
  const video = await videoOf(id);
  if (!video) return "nothing";
  atStep(id, "read", where);
  const seen = await readIn(video.file, where).catch(() => "failed" as const);
  if (seen === "away") return "away";
  await query("insert into subtitles (song_id, language, lines) select id, 'picture', $2 from songs where id = $1 on conflict do nothing", [id, seen === "failed" ? null : JSON.stringify(seen)]);
  return typeof seen === "object" && seen.seen.some(([, boxes]) => boxes.length) ? "read" : "nothing";
}

/** Marks songs to be listened to: these, or all of them. A song that was heard already is not heard again. */
export async function wantHeard(ids: string[] | null): Promise<void> {
  if (!ears()) return;
  await query(`update songs s set listen = true where ($1::uuid[] is null or id = any($1)) and not listen and not missing and problem is null
     and not exists (select from heard h where h.song_id = s.id and h.by = 'ears' and h.version >= ${EARS_VERSION})`, [ids]);
  const k = kept();
  if (ids) k.next = [...ids, ...k.next.filter((id) => !ids.includes(id))].slice(0, 50);        // the one that is open now goes first
  void listenAll();
}

/** A song that was heard already, and has other lyrics since: the AI says when these are sung. */
async function wantPlaced(song: Details): Promise<{ listening: true } | null> {
  if (!ears() || !song.heard || kept().away || !(await sungOf(song.id))) return null;
  const { placing, next } = kept(), name = `${song.id} ${song.own ?? song.raw?.length ?? 0} ${song.ears}`;
  if (!song.listen && placing.has(name)) return null;             // it was tried, and something is wrong with it
  if (!song.listen) { placing.add(name); await query("update songs set listen = true where id = $1", [song.id]); next.unshift(song.id); }
  void listenAll();
  return { listening: true };
}

const WAITING = "listen and not missing and problem is null";
export const HEARD = `exists (select from heard h where h.song_id = songs.id and h.by = 'ears' and h.version >= ${EARS_VERSION})`;
// the one that is open now goes first, then those that only need their lyrics put in time, which is quick
const TURN = `order by array_position($1::uuid[], id), ${HEARD} desc, added_at desc, id`;
/** The songs that are worked on now; null when no listening AI was set up. */
export const atWork = (): string[] | null => (ears() ? [...kept().now.keys()] : null);
/** The same as `listening`, for a page that asks often: another `synced` as soon as a song got further, and whether any still waits. */
export async function syncedNow(): Promise<{ synced: string; syncing: boolean }> {
  const now = atWork();
  if (!now) return { synced: "", syncing: false };
  const [n] = await query<{ waiting: number; ready: number }>(`select (count(*) filter (where listen))::int as waiting, (count(*) filter (where ${HEARD} and not listen))::int as ready from songs where not missing and problem is null`);
  return { synced: [n.waiting, n.ready, ...now.sort()].join(" "), syncing: n.waiting > 0 };
}
/** How far the listening AI is, and with which songs: no more than 50 of each kind are named. */
export async function listening(): Promise<Preparing> {
  const k = kept(), [[counts], next, done, now] = await Promise.all([
    query<{ total: number; waiting: number; left: number; ready: number }>(`select count(*)::int as total, (count(*) filter (where listen))::int as waiting,
      (count(*) filter (where not ${HEARD}))::int as left, (count(*) filter (where ${HEARD} and not listen))::int as ready from songs where not missing and problem is null`),
    query<Prepared>(`select id, title, artist from songs where ${WAITING} ${TURN} limit 50`, [k.next]),
    query<Prepared>(`select id, title, artist from songs join heard on heard.song_id = songs.id and by = 'ears' and version >= ${EARS_VERSION} where not listen and not missing and problem is null order by made_at desc limit 50`),
    query<Prepared>("select id, title, artist from songs where id = any($1)", [[...k.now.keys()]])]);
  return { on: !!ears(), away: k.away, ...counts, now: now.flatMap((s) => { const is = k.now.get(s.id); return is ? [{ ...s, step: is.step, elsewhere: is.elsewhere }] : []; }), next, done, elsewhere: [...k.now.values()].some((is) => is.elsewhere) };
}

let back: ReturnType<typeof setTimeout> | undefined;
/** Listens to what was asked for, one song for each computer that helps (D108). When nobody is there it stops, and looks again soon. */
export async function listenAll(): Promise<void> {
  const k = kept();
  if (!ears()) return;
  if (k.running) { k.again = true; return; }
  k.running = true;
  clearTimeout(back);
  try {
    // lines are put in time in a better way now: what the AI told is kept, so this is quick
    await query("update songs set listen = true where not listen and exists (select from placed p where p.song_id = songs.id and p.told is not null and p.placed_by < $1)", [PLACED_BY]);
    // lyrics are looked for in a better way now, or some of them only one listener heard: once for each start, for when the lyrics site does not answer
    const old = online() ? await query<{ id: string }>(`select s.id from songs s join lyrics l on l.song_id = s.id where not s.listen and not s.missing and s.problem is null and not (s.id = any($1))
       and exists (select from heard h where h.song_id = s.id and h.by = 'ears' and h.version >= ${EARS_VERSION}) and (l.found_by < $2 or (l.unsure and not exists (select from heard h where h.song_id = s.id and h.by = 'again')))`, [[...k.tried], FOUND_BY]) : [];
    for (const { id } of old) k.tried.add(id);
    if (old.length) await query("update songs set listen = true where id = any($1)", [old.map((o) => o.id)]);
    // nobody has published their words, or not all of them, but they may stand in their video
    await query(`update songs s set listen = true where not listen and not missing and problem is null and exists (select from heard h where h.song_id = s.id and h.by = 'ears' and h.language is not null)
       and exists (select from lyrics l where l.song_id = s.id and (l.source in ('heard', 'none') or l.gap)) and not exists (select from own_lyrics o where o.song_id = s.id) and not exists (select from subtitles p where p.song_id = s.id and p.language = 'picture')
       and (s.video or exists (select from links k where k.song_id = s.id and k.video_sound and not k.music))`);
    // or they go on in another language
    await query(`update songs s set listen = true where not listen and not missing and problem is null and not (s.id = any($1)) and exists (select from heard h where h.song_id = s.id and h.by = 'ears' and h.words is not null and h.version >= ${EARS_VERSION} and h.version < ${EARS_PARTS})
       and exists (select from lyrics l where l.song_id = s.id and l.found_by >= $2 and (l.source = 'none' or l.gap)) and not exists (select from own_lyrics o where o.song_id = s.id)`, [[...k.asked], FOUND_BY]);
    do {
      k.again = false;
      k.away = "away" === await shareOut<Where>({
        song: async (going) => (await query<{ id: string }>(`select id from songs where ${WAITING} and not (id = any($2)) ${TURN} limit 1`, [k.next, going]))[0]?.id ?? null,
        place: async (going, out) => earsNow(await helpers(), going, out, await alongside()),          // for each song again: a PC may be turned on or off meanwhile
        instead: async (where, going, next) => (where.elsewhere || !going.length ? next
          : fromTheBack((await query<{ id: string }>(`select id from songs where ${WAITING} and not (id = any($2)) ${TURN}`, [k.next, going])).map((s) => s.id), going, k.next)),
        work: async (id, where) => {
          k.away = false;
          try { const done = await hear(id, where); if (done) k.next = k.next.filter((n) => n !== id); return done; } finally { k.now.delete(id); }
        },
      });
    } while (k.again && !k.away);
  } catch (e) {
    console.error("listening stopped:", e);
  } finally {
    k.running = false; k.now.clear();
  }
  if (k.away) back = setTimeout(() => void listenAll(), 20_000).unref();
  void learnStarts();      // not before: what is asked for meanwhile would wait for it
}

async function hear(id: string, where: Where): Promise<boolean> {
  let song = await read(id);
  const stored = await storedSong(id);
  if (song && stored && !song.heard) {
    const file = await inFile(song);
    if (!file && !settled(song) && online()) { await lookFor(song); song = (await read(id)) ?? song; }      // its lyrics tell the language
    let sound: Buffer | null = null;
    const step = (step: Step) => atStep(id, step, where);
    step("part");
    // the singer is taken out first: karaoke has it ready then, and a voice alone is understood better
    try { if ((await partsState(id)) === "unknown" && (await makeParts(id, stored.file, where)) === "away") return false; } catch (e) { console.warn(`${id} could not be parted:`, (e as Error).message.slice(0, 200)); }
    const voice = await partOf(id, "voice");
    try { sound = await soundOf(voice?.file ?? stored.file); if (voice) await keepSung(id, sungIn(new Int16Array(sound.buffer, sound.byteOffset, sound.length >> 1), 16_000)); } catch (e) { console.warn(`${id} could not be listened to:`, (e as Error).message.slice(0, 200)); }
    step("hear");
    const told = sound?.length ? await listenTo(sound, file ? hintFrom("file", file.raw) : hintFrom(song.source, song.raw), where, maybeIn(song.title)) : "failed";
    if (told === "away") return false;
    await keep(id, "ears", EARS_VERSION, typeof told === "object" ? told.language : null, typeof told === "object" ? told.words : null);
    // now it is known which language it is sung in, so whether its name is a translation
    if (online() && typeof told === "object" && await findOwnNames(id, song.video_id, told.language, await heardIn(id)).catch((e) => { console.warn(`the names of ${id} could not be looked up:`, (e as Error).message); return false; })) await renamed(id);
  }
  song = await read(id);
  if (song && !settled(song) && !(await inFile(song))) await lookFor(song);
  song = await read(id);
  if (song?.heard && (song.gap || song.source === "none") && stored && online() && !(await inFile(song))) {
    const did = await hearParts(id, (await partOf(id, "voice"))?.file ?? stored.file, where);
    if (did === "away") return false;
    if (did === "other") { await query("update lyrics set found_by = 0 where song_id = $1", [id]); kept().looks.clear(); song = await read(id); if (song) await lookFor(song); song = await read(id); }
  }
  if (song?.heard && song.unsure && stored && online() && !(await heardAgain(id)) && !(await inFile(song))) {
    if ((await listenAgain(song, stored.file, where)) === "away") return false;
    await query("update lyrics set found_by = 0 where song_id = $1", [id]); kept().looks.clear(); song = await read(id); if (song) await lookFor(song); song = await read(id);
  }
  if (song?.heard && (song.source === "heard" || song.source === "none" || song.gap) && !(await inFile(song))) {
    const did = await readVideo(id, where);
    if (did === "away") return false;
    if (did === "read" && online()) { await query("update lyrics set found_by = 0 where song_id = $1", [id]); kept().looks.clear(); song = await read(id); if (song) await lookFor(song); song = await read(id); }
  }
  // now the words are known as well as they will be: when is each of them sung?
  const own = song && await inFile(song), now = await lyricsOf(id, true);
  atStep(id, "place", where);
  if (now?.raw && now.source !== "heard") try {
    const [told] = await query<{ language: string | null }>("select language from heard where song_id = $1 and by = 'ears'", [id]);
    if ((await placeSong(id, now.raw, !!own?.raw && !!parseLyrics(own.raw).timed, told?.language ?? null, where, now.source === "video" || now.source === "own" || await forThis(song!, now.raw))) === "away") return false;
  } catch (e) { console.warn(`the lyrics of ${id} could not be placed:`, (e as Error).message.slice(0, 200)); }
  if (song?.heard && stored && await recheck(song, stored.file, where) === "away") return false;
  await query("update songs set listen = false where id = $1", [id]);
  if (song && now?.raw && now.source !== "heard") await tellVersions(song);
  return true;
}

// ---- what somebody says is wrong is looked at again, before the admin is told (D161)
/** Puts the songs that were reported before the others. */
export async function checkReports(): Promise<void> {
  if (!ears()) return;
  const ids = (await query<{ id: string }>("update songs set listen = true where not missing and problem is null and id in (select song_id from fixes where kind = 'report' and state = 'waiting' and checked is null) returning id")).map((s) => s.id);
  if (!ids.length) return;
  const k = kept(); k.next = [...ids, ...k.next.filter((id) => !ids.includes(id))].slice(0, 50);
  if (!k.running) void listenAll();
}
const cut = (sound: Buffer, from: number, to: number) => sound.subarray(Math.round(from * 16_000) * 2, Math.round(to * 16_000) * 2);
/** Listens anew to the parts that were reported, looks for the lyrics once more with what is heard there, and keeps what would be put right for the admin to say yes to. Nothing that is shown changes. */
async function recheck(song: Details, file: string, where: Where): Promise<"done" | "away"> {
  const asked = await query<{ id: string; what: string | null; at: number | null; parts: Part[] | null; raw: string | null; base: string | null }>("select id, what, at_s::float8 as at, parts, raw, base from fixes where song_id = $1 and kind = 'report' and state = 'waiting' and checked is null", [song.id]);
  if (!asked.length) return "done";
  const text0 = (lines: Line[]) => textOf(rowsOf({ timed: [...lines].sort((a, b) => a.time - b.time), plain: "" }, 0));
  const say = (id: string, checked: string, raw: string | null = null, base: string | null = null, hears: string | null = null) => query("update fixes set checked = $2, checked_at = now(), raw = $3, base = $4, hears = $5 where id = $1 and state = 'waiting' and checked is null", [id, checked, raw, base, hears]);
  try {
    const own = !!(await inFile(song))?.raw, [first] = await query<{ language: string | null }>("select language from heard where song_id = $1 and by = 'ears'", [song.id]);
    if (asked.some((r) => r.parts || (r.what !== "time" && !own)) && (await readVideo(song.id, where)) === "away") return "away";
    atStep(song.id, "check", where);
    const shown = await lyricsOf(song.id), shift = shown?.shift ?? 0, text = (raw: string) => textOf(rowsOf(parseLyrics(raw), shift)), base = shown?.raw ? text(shown.raw) : "";
    const part = await partOf(song.id, "voice"), mix = await soundOf(file), voice = part ? await soundOf(part.file) : mix, length = mix.length / 32_000;
    let one = await heardIn(song.id), two = (await heardAgain(song.id)) ?? [], turn = 0, candidate: string | null = null, written: Line[] = [], lost = false;
    const wrong = asked.filter((r) => r.what !== "time" || r.parts), whole = wrong.some((r) => r.what && r.what !== "time" && r.at === null);
    if (wrong.length) {
      for (const [from, to] of whole ? partsFor(null, length) : wrong.flatMap((r) => [...(r.what && r.what !== "time" ? partsFor(r.at! - shift, length) : []), ...(r.parts ?? []).flatMap((p) => partsBetween(p.from - shift, (p.to ?? length + shift) - shift, length))])) {
        const hear = async (sound: Buffer) => { const told = await listenTo(cut(sound, from, to), asHint(first?.language), where); turn++; return told === "away" ? told : told === "failed" ? [] : told.words.map((w) => ({ ...w, at: w.at + from, line: turn * 10_000 + w.line })); };
        const alone = await hear(voice), around = alone === "away" ? alone : await hear(mix);
        if (alone === "away" || around === "away") return "away";
        one = fresh(one, alone); two = fresh<Heard>(two, around);
      }
      if (!own || wrong.some((r) => r.parts)) {      // the admin may ask about words of their own
        const look = async (published: boolean) => (online() ? await seek(song, async () => one, async () => two, published).catch(() => null) : null);
        // the published words by themselves too: the video's may be the ones that lack something (D167)
        const found = await look(false), published = found?.source === "lrclib" ? null : await look(true), best = fuller(found, published, one), raw = best?.raw ? certain(best.raw) : shown?.raw ?? "", read = parseLyrics(raw).timed, lines = read && (best ?? shown)?.source === "video" ? asHeard(read, one, two) : read;
        lost = online() && !best && !!song.title && !!song.artist;      // it could not be looked for, so nobody knows whether there is more
        written = lines ?? [];
        candidate = lines || !raw ? text(toLrc(filled(lines ? withWords(lines, one, song.duration) : [], one, await sungOf(song.id), two))) : null;
      }
    }
    /** The lines of a part where they are sung, listened to with the music around the singer: another sound than the one they were put in time by. */
    const inTime = async (now: string, from: number, to: number): Promise<string | "away" | "failed"> => {
      const every = parseLyrics(now).timed ?? [], lines = every.filter((l) => l.text && l.time >= from && l.time <= to), [a, b] = [Math.max(0, from - shift - 5), Math.min(length, to - shift + 8)];
      const told = lines.length ? await placeIn(cut(mix, a, b), lines.map((l) => ({ time: l.time - shift - a, text: l.text })), first?.language ?? null, where) : "failed";
      if (told === "away" || told === "failed") return told;
      const put = retimed(lines, told.map((t) => ({ ...t, words: t.words.map(([w, x, y, p]) => [w, x + a + shift, y + a + shift, p] as [string, number, number, number]) })));
      return text0(every.map((l) => put[lines.indexOf(l)] ?? l));
    };
    const heardThere = (now: string, from: number, to: number) => wordsIn((parseLyrics(now).timed ?? []).filter((l) => l.time >= from && l.time <= to), one.map((w) => ({ ...w, at: w.at + shift })));
    for (const r of asked) {
      const ranges = rangesOf(r), last = r.parts?.at(-1), [a, b] = last ? [last.from, last.to ?? Infinity] : r.at === null ? [0, 0] : [r.at - 4, r.at + 8];
      const hears = one.filter((w) => w.at + shift > a && w.at + shift < b).map((w) => w.text.trim()).join(["zh", "ja", "yue"].includes(first?.language ?? "") ? "" : " ").slice(0, 300) || null;
      let now = base, missed = false;
      for (const { is, from, to } of ranges) {
        if (is !== "time" && candidate && (is === "part" || !own)) {
          const next = replaced(now, candidate, from, to, is === "missing", (l) => !written.some((w) => Math.abs(w.time + shift - l.time) < 0.02));
          if (!own || heardThere(next, from, to) > heardThere(now, from, to)) now = next;      // words of the admin's own only give way to ones with more of what is heard
        }
        if (is === "time" || is === "part") {
          const put = await inTime(now, from, to);
          if (put === "away") return "away";
          if (put === "failed") missed ||= is === "time"; else now = put;
        }
      }
      const other = r.parts || r.what === "time" ? changedIn(base, now) : wordsOnly(base, now);
      if (other.length) await say(r.id, "found", now, base, hears);
      else if (own && !r.parts && r.what !== "time") await say(r.id, "own", null, null, hears);
      else await say(r.id, missed ? "failed" : lost ? "failed" : "same", null, null, hears);
    }
  } catch (e) {
    console.warn(`a report about ${song.id} could not be looked at:`, (e as Error).message.slice(0, 200));
    for (const r of asked) await (r.raw ? say(r.id, "found", r.raw, r.base) : say(r.id, "failed"));      // what was found before is not lost with it
  }
  return "done";
}

/** Under another name other lyrics may be found, and it is found by how that sounds. */
export async function renamed(id: string): Promise<void> {
  await query("update lyrics set found_by = 0 where song_id = $1", [id]);
  kept().looks.clear();
  void readNames();
}

/** Keeps what the admin wrote for a song. Lines that were there before keep their times, and a shift only goes for those. */
export async function ownWords(id: string, typed: string): Promise<"kept" | "unclear" | "none"> {
  const shown = await lyricsOf(id), made = shown && byHand(typed, shown.raw);
  if (!made) return shown ? "unclear" : "none";
  await query("insert into own_lyrics (song_id, raw) values ($1, $2) on conflict (song_id) do update set raw = $2, made_at = now()", [id, made.raw]);
  placeAnew(id);
  if (!made.kept) await query("update lyrics set shift = 0 where song_id = $1", [id]);
  return "kept";
}
/** A song's lyrics for the page where they are edited. The times in `holes` are the recording's own, those of the lines are without the shift. */
export type Editing = Shown & Checked & { song: Song; /** Which language was heard. */ language: string | null };
export async function checkedWords(id: string): Promise<Editing | undefined> {
  const [song, shown] = await Promise.all([getSong(id), lyricsOf(id)]);
  if (!song || !shown) return undefined;
  const { timed, plain } = parseLyrics(shown.raw ?? ""), shift = shown.shift, heard = (await heardIn(id)).filter((h) => !h.by), [told] = await query<{ language: string | null }>("select language from heard where song_id = $1 and by = 'ears'", [id]);
  const lines = (timed ?? []).map((l) => ({ ...l, time: l.time + shift, ...(l.words && { words: l.words.map((w) => ({ ...w, at: w.at + shift })) }) })), is = checked(lines, heard, timed || !plain ? await sungOf(id) : null, await heardAgain(id));
  return { ...shown, song: song as Song, language: told?.language ?? null, ...is };
}
const said = new Map<string, Record<string, string>>();
/** The same lyrics the way they sound; kept for as long as Housetune runs, for the dictionaries take a moment. */
export async function soundingWords(id: string): Promise<Record<string, string> | undefined> {
  const shown = await checkedWords(id);
  if (!shown) return undefined;
  // what was heard as well: two lines can only be compared when both can be read
  const { timed, plain } = parseLyrics(shown.raw ?? ""), told = [...shown.lines.map((l) => l.heard ?? ""), ...shown.holes.map((h) => h.text)], lines = [...new Set([...(timed ? timed.map((l) => l.text) : plain.split("\n")), ...told])].filter((l) => /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(l)).slice(0, 1000), name = lines.join("\n");
  if (!lines.length) return {};
  let is: Record<string, string> | undefined = said.get(name);
  if (!is) {
    const all = await soundsOf(lines, hintFrom("own", name) ?? "").catch((e) => { console.warn(`the lines of ${id} could not be written as they sound:`, (e as Error).message.slice(0, 200)); return null; });
    if (!all) return {};
    is = Object.fromEntries(lines.map((l, i) => [l, all[i]] as const).filter(([, s]) => s));
    said.set(name, is!);
    if (said.size > 50) said.delete(said.keys().next().value!);
  }
  return is;
}

/** Back to the lyrics that were found. */
export async function foundWords(id: string) { await query("delete from own_lyrics where song_id = $1", [id]); placeAnew(id); }
/** Only the last words of a song are kept in time, so ones that come back have to be put in time once more. */
const placeAnew = (id: string) => { const { placing } = kept(); for (const name of placing) if (name.startsWith(`${id} `)) placing.delete(name); };

let soon: ReturnType<typeof setTimeout> | undefined;
/** Shows a song's lyrics later, or earlier when it is less than 0. A minute after the last move it is learned from. */
export async function moveLyrics(id: string, shift: number): Promise<boolean> {
  clearTimeout(soon);
  soon = setTimeout(() => void learnStarts(), 60_000).unref();
  return (await query(`insert into lyrics (song_id, source, shift, found_by) select id, 'none', $2, 0 from songs where id = $1 and not missing
     on conflict (song_id) do update set shift = $2 returning 1`, [id, shift])).length > 0;
}
