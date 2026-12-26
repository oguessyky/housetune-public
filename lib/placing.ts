import { createHash } from "node:crypto";
import { withWords, toLrc, type Heard } from "./align.ts";
import { query } from "./db.ts";
import { placeIn, soundOf, type Where } from "./ears.ts";
import { LEAST_LINES, LEAST_SONGS, LineNet, inWindow, learnFrom, riseIn, windowAt } from "./learn-lines.ts";
import { parseLyrics, type Line } from "./lrc.ts";
import { partOf, sungOf } from "./parts.ts";
import { PLACED_BY, agreedOn, gathered, outOfSilence, placeLines, taughtBy, unsureOf, withAlone, writtenFor, type Told, type Unsure } from "./timing.ts";

// A song's lyrics, as they are known before, are put where the AI says their words are sung (D53). It is asked once for
// each text; other lyrics, or a file that was changed, are asked about again. What it told is kept with the sound around
// each line's start, so that when more is learned about starts (D54) every song has it, without listening again.

const nameOf = (raw: string) => createHash("sha256").update(raw).digest("base64url").slice(0, 22);
type Row = { of: string; told: Told[] | null; raw: string | null; placed_by: number; near: Buffer | null };
const rowOf = async (id: string) => (await query<Row>("select of, told, raw, placed_by, near from placed where song_id = $1", [id]))[0];
type Kept = { net?: Promise<LineNet | null>; learning: boolean; again: boolean };
const holder = globalThis as typeof globalThis & { housetunePlacing?: Kept };
const kept = () => (holder.housetunePlacing ??= { learning: false, again: false });
const netNow = () => (kept().net ??= query<{ net: unknown }>("select net from learned where name = 'lines'").then(([row]) => LineNet.read(row?.net)));

/** The lyrics as they were placed; null when these have not been. When lines are put in time in a better way, they stay as they are until it is their turn (D147). */
export async function placedAs(id: string, raw: string): Promise<{ raw: string | null } | null> {
  const [row] = await query<Row>("select of, raw, placed_by, near from placed where song_id = $1", [id]);
  return row?.of === nameOf(raw) && row.near ? { raw: row.raw } : null;
}

/** `all`: someone wrote these words for this very recording, so none is left out. `own`: times someone wrote in the song's own file are theirs, so only its words get times. */
export async function placeSong(id: string, raw: string, own: boolean, language: string | null, where: Where, all = false): Promise<"done" | "away"> {
  const lines = parseLyrics(raw).timed, row = await rowOf(id), of = nameOf(raw), known = row?.of === of;
  if (known && row.placed_by >= PLACED_BY && row.near) return "done";
  let told = known ? row.told : null, near: Buffer | null = null, made: string | null = null;
  const voice = lines?.some((l) => l.text) ? await partOf(id, "voice") : undefined;
  if (lines && voice) {
    const sound = await soundOf(voice.file);
    if (!told) {
      const said = await placeIn(sound, lines.filter((l) => l.text), language, where);
      if (said === "away") return "away";
      told = said === "failed" ? null : said;
    }
    if (told) {
      told = gathered(outOfSilence(told, await sungOf(id)), lines.filter((l) => l.text).map((l) => l.time));
      const heard = new Int16Array(sound.buffer, sound.byteOffset, sound.length >> 1);
      near = Buffer.concat(told.map((t) => windowAt(heard, 16_000, t.words[0]?.[1] ?? 0)));
      const start = startOf(told, near, await netNow()), unsure = unsureOf(lines, told, placed(lines, told, own, start, all, false));
      if (unsure.length) {
        for (const line of unsure) {
          const alone = await aloneIn(sound, line, language, where);
          if (alone === "away") { await remember(id, of, told, known); return "away"; }
          told[line.no] = { ...told[line.no], alone: agreedOn(line, alone, told[line.no].words) };
        }
      }
      made = toLrc(placed(lines, told, own, start, all));
    }
  }
  await query(`insert into placed (song_id, of, told, raw, placed_by, before, near, own, whole) select id, $2, $3, $4, $5, $6, $7, $8, $9 from songs where id = $1
     on conflict (song_id) do update set of = $2, told = $3, raw = $4, placed_by = $5, before = $6, near = $7, own = $8, whole = $9, made_at = now()`, [id, of, told && JSON.stringify(told), made, PLACED_BY, raw, near ?? Buffer.alloc(0), own, all]);
  return "done";
}

/** What was told so far, when the listener goes away in the middle: it is not asked for that again. */
const remember = (id: string, of: string, told: Told[], known: boolean) => (known ? query("update placed set told = $2 where song_id = $1 and of = $3", [id, JSON.stringify(told), of])
  : query("insert into placed (song_id, of, told, placed_by) select id, $3, $2, 0 from songs where id = $1 on conflict (song_id) do update set of = $3, told = $2, raw = null, placed_by = 0, before = null, near = null", [id, JSON.stringify(told), of]));

/** One line in its own stretch of the song: beside the lines around it, it was lost. */
async function aloneIn(voice: Buffer, line: Unsure, language: string | null, where: Where): Promise<Told["words"] | "away"> {
  const from = Math.max(0, line.time - 0.4), part = voice.subarray(Math.round(from * 16_000) * 2, Math.round((line.until + 0.2) * 16_000) * 2);
  const told = part.length ? await placeIn(part, [{ time: line.time - from, text: line.text }], language, where) : "failed";
  return told === "away" ? "away" : told === "failed" ? [] : told[0].words.map(([w, a, b, p]) => [w, a + from, b + from, p]);
}

const windowsIn = (near: Buffer, lines: number) => { const size = near.length / lines; return (i: number) => { const w = near.subarray(i * size, (i + 1) * size); return inWindow(w) ? w : null; }; };
/** Where a line starts, near where its first word was heard: as it was learned, or by the fixed rule. */
function startOf(told: Told[], near: Buffer, net: LineNet | null): (time: number) => number {
  const window = windowsIn(near, told.length), of = new Map(told.map((t, i) => [t.words[0]?.[1], i]));
  return (time) => { const w = window(of.get(time) ?? -1); return w ? time + (net ? net.startIn(w) : riseIn(w)) : time; };
}

export function placed(lines: Line[], told: Told[], own: boolean, snap: (time: number) => number, all = false, alone = true): Line[] {
  const known = alone ? (shown: Line[]) => withAlone(lines, told, shown, !own && !writtenFor(lines, told)) : (shown: Line[]) => shown;
  if (!own) return known(placeLines(lines, told, snap, all));
  const heard: Heard[] = told.filter((t) => t.sure >= 0.3).flatMap((t) => t.words.map(([text, at, , p]) => ({ text, at, p })));
  return known(withWords(lines.map(({ time, text }) => ({ time, text })), heard, null));
}

// ---- learning
type Lesson = { song_id: string; told: Told[]; near: Buffer; before: string; raw: string; own: boolean; shift: number; whole: boolean };
const MOST = 400;      // songs, the newest: that is plenty, and takes a minute
const all = () => query<Lesson>(`select p.song_id, p.told, p.near, p.before, p.raw, p.own, coalesce(l.shift, 0)::float8 as shift, (p.whole or coalesce(l.source = 'video', false)) as whole from placed p left join lyrics l on l.song_id = p.song_id
   where p.told is not null and p.raw is not null and p.before is not null and length(p.near) > 0
     and not exists (select from own_lyrics o where o.song_id = p.song_id)      -- their times were taken from what was learned before
   order by p.made_at desc limit ${MOST}`);
const taught = (songs: Lesson[]) => songs.flatMap((s) => taughtBy(s.song_id, parseLyrics(s.before).timed ?? [], s.told, windowsIn(s.near, s.told.length), parseLyrics(s.raw).timed ?? [], s.shift));

/** Learns again where lines start, when there is something new to learn from, and puts every song's lines there. */
export async function learnStarts(): Promise<void> {
  const k = kept();
  if (k.learning) { k.again = true; return; }
  k.learning = true;
  try {
    do {
      k.again = false;
      const songs = await all(), lessons = taught(songs), what = createHash("sha256").update(JSON.stringify(songs.map((s) => [s.song_id, s.shift, nameOf(s.before)]).sort())).digest("base64url");
      if ((await query<{ from_what: string }>("select from_what from learned where name = 'lines'"))[0]?.from_what === what) continue;
      const { net, before, after, lines, songs: many } = await learnFrom(lessons);
      await query(`insert into learned (name, net, before, after, lines, songs, from_what) values ('lines', $1, $2, $3, $4, $5, $6)
         on conflict (name) do update set net = $1, before = $2, after = $3, lines = $4, songs = $5, from_what = $6, made_at = now()`, [net && JSON.stringify(net), before, after, lines, many, what]);
      const old = JSON.stringify(await netNow());
      k.net = Promise.resolve(net);
      if (JSON.stringify(net) === old) continue;
      for (const s of songs) {
        if (s.shift || s.own) continue;                // what someone set by hand, or wrote in the file, stays
        const made = toLrc(placed(parseLyrics(s.before).timed ?? [], s.told, s.own, startOf(s.told, s.near, net), s.whole));
        if (made !== s.raw) await query("update placed set raw = $2 where song_id = $1 and raw = $3", [s.song_id, made, s.raw]);
      }
    } while (k.again);
  } catch (e) {
    console.error("the timing of lines could not be learned:", e);
  } finally {
    k.learning = false;
  }
}

/** What was learned, for the settings: from how much, and how far off starts are with it and without it. */
export async function learnedSoFar() {
  const [row] = await query<{ on: boolean; before: number; after: number; lines: number; songs: number }>("select net is not null as on, before, after, lines, songs from learned where name = 'lines'");
  return { ...(row ?? { on: false, before: 0, after: 0, lines: 0, songs: 0 }), learning: kept().learning, needs: { lines: LEAST_LINES, songs: LEAST_SONGS } };
}
