import { randomUUID } from "node:crypto";
import { query, together } from "./db.ts";
import { ears } from "./ears.ts";
import { rowsOf, textOf } from "./edit-lines.ts";
import { changedIn, partIn, partOf, reportIn, type Change, type Part, type What } from "./fix.ts";
import { parseLyrics } from "./lrc.ts";
import { byHand } from "./own-lyrics.ts";
import { checkReports, lyricsOf, ownWords } from "./words.ts";

// Lyrics that invited people suggest, and what they say is wrong (D145). The listening side may only add one that waits, and take it back; the answer is the admin's.

/** How many one person may have waiting. */
export const MOST_WAITING = 30;
type State = "waiting" | "taken" | "refused";
export type Mine = { id: string; song: string; title: string; kind: "words" | "report"; what: What | null; at: number | null; state: State };
export type Fix = Mine & { /** The lyrics that these were made for, which stand on the left. */ was: string | null; /** What is sung there now, when that is another line than was reported. */ reads: string | null; artist: string; cover: boolean; /** Null: the admin, who picked a part (D171). */ who: string | null; said: string; /** What the admin wants listened to again besides. */ parts: Part[] | null; /** The line that is sung there. */ part: string | null; /** What was suggested, and what it changes; both only while it waits. */ raw: string | null; changes: Change[]; /** The lyrics are others now than when it was written. */ late: boolean; /** What came of listening again to what was reported (D161); null: not looked at yet. */ checked: Checked | null; hears: string | null; /** It is still looked at, so nobody has to answer yet. */ busy: boolean };
export type Checked = "found" | "same" | "own" | "failed";

/** The lyrics as everybody sees them, with the shift of the song in their times; null when it has none, undefined without such a song. */
async function shownNow(song: string): Promise<string | null | undefined> {
  const shown = await lyricsOf(song);
  return shown && (shown.raw ? textOf(rowsOf(parseLyrics(shown.raw), shown.shift)) : null);
}

export const fixesOf = (person: string, song: string | null = null) => query<Mine>(
  `select f.id, f.song_id as song, s.title, f.kind, f.what, f.at_s::float8 as at, f.state from fixes f join songs s on s.id = f.song_id
    where f.person_id = $1 and ($2::uuid is null or f.song_id = $2) order by f.made_at desc limit 50`, [person, song]);

/** `text`: all the lyrics as they should be. A later one of the same person takes the place of the one that waits. */
export async function suggest(person: string, song: string, text: unknown): Promise<"sent" | "unclear" | "same" | "many" | "none"> {
  const shown = await shownNow(song);
  if (shown === undefined) return "none";
  const made = typeof text === "string" ? byHand(text, shown) : null;
  if (!made || !parseLyrics(made.raw).timed && !parseLyrics(made.raw).plain) return "unclear";
  if (!changedIn(shown, made.raw).length) return "same";
  if (await full(person, song)) return "many";
  await together(async (ask) => {
    await ask("delete from fixes where person_id = $1 and song_id = $2 and kind = 'words' and state = 'waiting'", [person, song]);
    await ask("insert into fixes (id, song_id, person_id, kind, raw, before) values ($1, $2, $3, 'words', $4, $5)", [randomUUID(), song, person, made.raw, shown]);
  });
  return "sent";
}
export async function report(person: string, song: string, body: unknown): Promise<"sent" | "unclear" | "many" | "none"> {
  const is = reportIn(body), shown = await shownNow(song);
  if (shown === undefined) return "none";
  if (!is) return "unclear";
  if (await full(person, null)) return "many";
  await query("insert into fixes (id, song_id, person_id, kind, what, at_s, said, before) values ($1, $2, $3, 'report', $4, $5, $6, $7)", [randomUUID(), song, person, is.what, is.at, is.said, partOf(shown, is.at)]);
  return "sent";
}
/** Whether somebody has too many waiting; the one that a new suggestion takes the place of does not count. */
const full = async (person: string, but: string | null) => (await query<{ n: number }>("select count(*)::int as n from fixes where person_id = $1 and state = 'waiting' and not (kind = 'words' and song_id is not distinct from $2)", [person, but]))[0].n >= MOST_WAITING;
/** Takes one's own back while it waits. */
export const takeBack = async (person: string, id: string) => (await query("delete from fixes where id = $1 and person_id = $2 and state = 'waiting' returning 1", [id, person])).length > 0;

// ---- for the admin
export const MOST_PARTS = 10;
export type Asked = "asked" | "unclear" | "many" | "away" | "none";
/** A part that the admin picked is listened to again, together with what the report is about: one yes then takes all of it (D171). */
export async function partToo(id: string, body: unknown): Promise<Asked> {
  const part = partIn(body);
  if (!part) return "unclear";
  if (!ears()) return "away";
  const [is] = await query<{ many: number }>("select jsonb_array_length(coalesce(parts, '[]')) as many from fixes where id = $1 and kind = 'report' and state = 'waiting'", [id]);
  if (!is) return "none";
  if (is.many >= MOST_PARTS) return "many";
  await query("update fixes set parts = coalesce(parts, '[]') || $2::jsonb, checked = null, checked_at = null, made_at = now() where id = $1 and state = 'waiting'", [id, JSON.stringify([part])]);
  void checkReports().catch((e) => console.error("reports could not be looked at:", e));
  return "asked";
}
/** The same for a song that nobody reported. A second part goes to the report that waits already. */
export async function askAgain(song: string, body: unknown): Promise<Asked> {
  const part = partIn(body);
  if (!part) return "unclear";
  if (!ears()) return "away";
  if (await shownNow(song) === undefined) return "none";
  const [mine] = await query<{ id: string }>("select id from fixes where song_id = $1 and person_id is null and state = 'waiting'", [song]);
  if (mine) return partToo(mine.id, part);
  await query("insert into fixes (id, song_id, kind, at_s, parts) values ($1, $2, 'report', $3, $4::jsonb)", [randomUUID(), song, part.from, JSON.stringify([part])]);
  void checkReports().catch((e) => console.error("reports could not be looked at:", e));
  return "asked";
}
/** A report waits for the listening AI first, and not for ever: it may be away. */
const BUSY = "(f.kind = 'report' and f.state = 'waiting' and f.checked is null and $1 and f.made_at > now() - interval '3 hours')";
export const waitingFixes = async () => (await query<{ n: number }>(`select count(*)::int as n from fixes f join songs s on s.id = f.song_id and not s.missing where f.state = 'waiting' and not ${BUSY}`, [ears()]))[0].n;
/** What waits, the oldest first, then the latest answers. */
export async function allFixes(): Promise<Fix[]> {
  const rows = await query<Mine & { artist: string; cover: boolean; who: string | null; parts: Part[] | null; said: string; raw: string | null; before: string | null; base: string | null; checked: Checked | null; hears: string | null; busy: boolean }>(
    `select f.id, f.song_id as song, s.title, s.artist, s.cover_type is not null as cover, f.kind, f.what, f.at_s::float8 as at, f.state, p.known_as as who, f.parts, f.said, case when f.state = 'waiting' then f.raw end as raw, f.before, f.base, f.checked, f.hears, ${BUSY} as busy
       from fixes f join songs s on s.id = f.song_id and not s.missing left join people p on p.id = f.person_id
      order by f.state <> 'waiting', case when f.state = 'waiting' then f.made_at end, f.answered_at desc limit 100`, [ears()]);
  const now = new Map(await Promise.all([...new Set(rows.filter((r) => r.state === "waiting").map((r) => r.song))].map(async (song) => [song, await shownNow(song) ?? null] as const)));
  return rows.map(({ before, base, ...r }) => { const from = r.kind === "report" ? base : before; const reads = r.kind === "report" && r.state === "waiting" && before ? partOf(now.get(r.song) ?? null, r.at) : null; return { ...r, was: r.raw ? from : r.kind === "report" && r.state === "waiting" ? now.get(r.song) ?? null : null, reads: reads === before ? null : reads, part: r.kind === "report" ? before : null, changes: r.raw ? changedIn(from, r.raw).slice(0, 200) : [], late: !!r.raw && changedIn(from, now.get(r.song) ?? "").length > 0 }; });
}
/** `yes`: these are the lyrics now. `done`: it was put right by hand. `no`: it stays as it is. */
export async function answerFix(id: string, answer: unknown): Promise<boolean> {
  if (answer !== "yes" && answer !== "done" && answer !== "no") return false;
  const [fix] = await query<{ song: string; raw: string | null }>("select song_id as song, raw from fixes where id = $1 and state = 'waiting'", [id]);
  if (!fix || (answer === "yes" && !(fix.raw && (await ownWords(fix.song, fix.raw)) === "kept"))) return false;
  return (await query("update fixes set state = $2, answered_at = now() where id = $1 and state = 'waiting' returning 1", [id, answer === "no" ? "refused" : "taken"])).length > 0;
}
