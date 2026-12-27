import { whereBoth, wholeOnes } from "./both.ts";
import { asOne, agreed, align, filled, heardAs, linesOf, once, roughly, sungOf, timePlain, toLrc, weighed, type By, type Heard, type Stretch } from "./align.ts";
import { everyLine, lyricsIn, mended, notTold, spelled, timesShown, typedFor, whereShown, withMissing } from "./described.ts";
import { parseLyrics, type Line } from "./lrc.ts";
import { inSimple, isSimple } from "./simple.ts";
import { piecesOf } from "./singing.ts";

export type SongDetails = { title: string; artist: string; album: string; duration: number | null };
/** "own" is what the admin wrote (D113). "video" is what someone wrote for the song's own video, below it or as its subtitles. "heard" is what YouTube or the listening AI wrote down, for a song nobody else has the words of.
 *  `unsure`: some of it only one listener heard, so it was left out until a second one has listened too. */
export type FoundLyrics = { source: "own" | "file" | "lrclib" | "video" | "heard" | "none"; raw: string | null; unsure?: true;
  /** Someone sings for a while where none of these lines was understood: a version with words of its own, which may stand in its video (D126). */ gap?: true };
type Sources = { embedded: string | null; sidecar: string | null; online: boolean; fetch?: typeof fetch;
  heard?: (() => Promise<(Heard & By & { line?: number })[]>) | null; /** what a second listener heard; null when there was none yet */ again?: (() => Promise<Heard[] | null>) | null; sung?: (() => Promise<Stretch[] | null>) | null;
  /** What stands below its video, and its subtitles in the language that is sung. */ said?: (() => Promise<string | null>) | null; subtitles?: (() => Promise<Line[] | null>) | null;
  /** What is drawn into its picture: for a song nobody has published the words of, or that has words of its own in a part. */ pictured?: (() => Promise<(Line & { parts?: string[] })[] | null>) | null;
  /** What somebody wrote for other versions of the song that are here too (D152). */ versions?: (() => Promise<Line[][]>) | null };
type Entry = { trackName?: string; artistName?: string; duration?: number; syncedLyrics?: string | null; plainLyrics?: string | null };

/** Raised when lyrics are looked for in a better way than before, so they are looked for again. */
export const FOUND_BY = 24;
const PART = { words: 20, seconds: 10, lines: 3 };      // of a second song, before it is one
const OWN_PART = 6;      // seconds of singing that no line explains, before it is taken for a part with words of its own
const ALIKE = 0.03;     // two versions that have as many of the words that were heard, but for this part, fit alike
const LASTING = 15;     // seconds of singing without a line, in all: then it may go on in another language (D142)
const MOST_SEARCHES = 14, LIBRARY = "https://lrclib.net/api";
const NOISE = /\b(official|music video|lyrics?( video)?|audio|video|mv|m\/v|visuali[sz]er|hd|hq|4k|full( ver(sion)?)?|live( at .*)?|concert|best|performance|ost|soundtrack|(ep|episode|ver(sion)?)\.?\s*\d+(\.\d+)*|(feat|ft)\.? .*)(?=\W|$)/gi;

const fold = (text: string) => text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

const SAYS_VIDEO = /官方|高清|完整|正式|動態|动态|歌詞|歌词|字幕|中字|首播|現場|现场|演唱會|演唱会|伴奏|翻唱|[女男]生版|版本?|(公式|フル)(?=\W|$)/g;
/** What says that a song is somebody's own, or a cover: no name of it, when it stands in brackets (D141). */
const LABEL = /^(オリジナル(楽曲|曲|ソング|mv)?|歌ってみた|弾いてみた|カバー|(original|cover)( (song|music|mv))?|原[创創](歌?曲|音[乐樂])?|翻唱|自作曲|오리지널( ?곡)?|커버)$/i;
/** What stands in 【 】 or 《 》 is often the song itself, in two languages one after the other. */
const inBrackets = (title: string) => [...title.matchAll(/【([^】]+)】|《([^》]+)》/g)].flatMap((m) => {
  const name = (m[1] ?? m[2]).replace(NOISE, " ").replace(SAYS_VIDEO, " ").replace(/(?<=\p{Script=Han}) +(?=\p{Script=Han})/gu, "").trim(), own = /^[^A-Za-z]*\p{Script=Han}[^A-Za-z]*(?= [A-Za-z])/u.exec(name)?.[0].trim();
  return own ? [own, name.slice(own.length)] : [name];
});

/** The names in a video's title, without what says it is a video. What stands in quotes comes first. */
export function namesIn(title: string): string[] {
  const quoted = [...title.matchAll(/「([^」]+)」|『([^』]+)』|“([^”]+)”|"([^"]+)"/g)].map((m) => m.slice(1).find(Boolean)!);
  const rest = title.replace(/「[^」]*」|『[^』]*』|“[^”]*”|"[^"]*"/g, " | ").replace(/\([^)]*\)|\[[^\]]*\]|【[^】]*】|（[^）]*）/g, " ").replace(/《[^》]*》/g, " ").split(/[|｜•/：×✕\uFFFC]|\s[-–—~]\s|[–—]/);
  const names = [...quoted, ...inBrackets(title), ...rest].map((n) => n.replace(NOISE, " ").replace(/\s+/g, " ").replace(/^[\s\-:,.]+|[\s\-:,.]+$/g, "")).filter((n) => fold(n).length > 1 && !(LABEL.test(n) && title.includes(`【${n}】`)));
  return [...new Map(names.map((n) => [fold(n), n])).values()].slice(0, 5);
}

/** How many of the words that were heard stand in these lines, in their order. */
/** How many of the words that were heard these lines have. */
export const wordsIn = (lines: Line[], heard: Heard[]) => { const text = lines.map((l) => l.text).join(" "); return Math.round(heardAs(text, heard) * piecesOf(text).length); };

/** Where someone sings between lines that were understood, for more than a line or two. `all`: a line counts that was not understood, too. */
function holesIn(lines: Line[], sung: Stretch[] | null, all = false): { part: Stretch; free: number }[] {
  if (!sung) return [];
  const spans = lines.filter((l) => l.text && (l.words || all)).map((l): Stretch => [l.time - 0.5, (l.words?.at(-1)!.at ?? l.time + piecesOf(l.text).length * 0.35) + 1]).sort((a, b) => a[0] - b[0]);
  const holes: { part: Stretch; free: number }[] = [];
  let from = -Infinity;
  for (const [a, b] of [...spans, [Infinity, Infinity] as Stretch]) {
    if (a > from) { const free = sung.reduce((n, [s, e]) => n + Math.max(0, Math.min(e, a) - Math.max(s, from)), 0); if (free >= OWN_PART) holes.push({ part: [from, a], free }); }
    from = Math.max(from, b);
  }
  return holes;
}
/** How many seconds that is. */
export const unexplained = (lines: Line[], sung: Stretch[] | null, all = false): number => holesIn(lines, sung, all).reduce((n, h) => n + h.free, 0);

/** What two listeners heard, as lines. A word or two inside of one that were hardly heard belong to it, for without them it is cut in pieces, and so does one at its end that both wrote the same way (D153);
 *  and one word that is left of a longer line says nothing (D141). */
function bothHeard(heard: (Heard & { line?: number; both?: true })[], clear: (Heard & { line?: number })[], second: Heard[]): Line[] {
  const is = new Set(clear), beside = (h: Heard & { line?: number }, i: number) => [-1, 1].filter((way) => [1, 2].some((n) => { const o = heard[i + n * way]; return o && o.line === h.line && is.has(o); })).length;
  const whole = heard.filter((h, i) => is.has(h) || (h.line !== undefined && beside(h, i) >= (h.both ? 1 : 2)));
  const lines = linesOf(whole).filter(agreed(whole, second)), last = (l: Line) => l.words!.at(-1)!.at;
  const all = [...lines, ...linesOf(clear).filter(agreed(clear, second)).filter((l) => !lines.some((o) => o.time <= last(l) && last(o) >= l.time))].sort((a, b) => a.time - b.time), shown = new Set(all.flatMap((l) => l.words!.map((w) => w.at)));
  return all.filter((l) => {
    if (l.words!.length > 1 || /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(l.text)) return true;
    const its = heard.find((h) => h.at === l.time)?.line, rest = its === undefined ? [] : heard.filter((h) => h.line === its && h.at !== l.time);
    return !rest.length || rest.some((h) => shown.has(h.at));
  });
}

/** The lines of another version that are sung in this one, where most of them are: else it is another song of that name. None that was not understood is
 *  kept, unless it stands between two that were and there is room for it. */
function fromVersion(written: Line[][], heard: Heard[], length: number | null, sung: Stretch[] | null): Line[] {
  let best: Line[] = [];
  for (const its of written) {
    const own = its.filter((l) => l.text), lines = once(align(own, heard, length, sung) ?? []), known = lines.filter((l) => l.words);
    if (known.length < Math.max(4, own.length * 0.5) || known.length <= best.filter((l) => l.words).length) continue;
    best = lines.filter((l, i) => l.words || (i > 0 && lines[i - 1].words && lines[i + 1]?.words && lines[i - 1].text !== l.text && lines[i + 1].time - l.time > piecesOf(l.text).length * 0.2));
  }
  return best;
}

/** The file first, then LRCLIB (D12), in time with the recording where what was heard in it tells how. Null
 *  means the answer is not known yet: ask again later. */
export async function findLyrics(song: SongDetails, from: Sources): Promise<FoundLyrics | null> {
  const inFile = [from.embedded, from.sidecar].filter((l): l is string => !!l?.trim());
  const best = inFile.find((l) => parseLyrics(l).timed) ?? inFile[0];
  if (best) return { source: "file", raw: best };
  if (!from.online || !song.title || !song.artist) return null;

  const get = async (path: string, asked: Record<string, string>): Promise<unknown> => {
    const url = new URL(LIBRARY + path);
    for (const [k, v] of Object.entries(asked)) url.searchParams.set(k, v);
    const answer = await (from.fetch ?? fetch)(url, { headers: { "user-agent": "self-hosted-music-player" }, signal: AbortSignal.timeout(10_000) });
    if (answer.status === 404) return null;
    if (!answer.ok) throw new Error(`lrclib said ${answer.status}`);
    return answer.json();
  };
  const text = (l: string | null | undefined) => (typeof l === "string" && l.trim() ? l : null);
  try {
    const exact = (await get("/get", { track_name: song.title, artist_name: song.artist, ...(song.album && { album_name: song.album }),
      ...(song.duration && { duration: String(Math.round(song.duration)) }) })) as Entry | null;
    const known = text(exact?.syncedLyrics) ?? text(exact?.plainLyrics), heard = from.heard ? await from.heard() : [], sung = from.sung ? await from.sung() : null;
    if (known && !heard.length) return { source: "lrclib", raw: known };

    const fit = (entry: Entry, ears: Heard[], piece = false) => {
      const timed = text(entry.syncedLyrics) && parseLyrics(entry.syncedLyrics!).timed;
      const lines = timed && align(timed, ears, song.duration, sung, piece ? "some" : null), known = lines ? lines.filter((l) => l.words) : [];
      return lines && known.length ? { entry, lines, sure: known.length / timed.filter((l) => l.text).length, count: known.length, words: wordsIn(known, ears), from: known[0].time, to: known.at(-1)!.words!.at(-1)!.at } : null;
    };
    type Fit = NonNullable<ReturnType<typeof fit>>;
    const simple = isSimple(song.title), asNamed = (f: Fit) => isSimple(f.entry.syncedLyrics ?? "") === simple;
    const better = (a: Fit, b: Fit) => (Math.abs(a.words - b.words) > Math.max(a.words, b.words) * ALIKE ? a.words > b.words : a.count !== b.count ? a.count > b.count : asNamed(a) && !asNamed(b));

    // under a video's title it is not known by that name, so it is searched for by the names in it
    const names = namesIn(song.title), artist = song.artist.split(/[,(&、]| - Topic/)[0].trim(), entries: Entry[] = exact ? [exact] : [], seen = new Set(entries.map((e) => e.syncedLyrics ?? e.plainLyrics));
    const pairs = names.flatMap((a, i) => names.slice(i + 1).map((b) => `${a} ${b}`));
    // by its bare name as well: the site may know its singer only in other letters
    const searches = [...new Set([...names.slice(0, 1).map((n) => `${n} ${artist}`), ...pairs.slice(0, 3), ...names.flatMap((n) => (inSimple(n) !== n ? [inSimple(n)] : [])), ...names, ...names.slice(1).map((n) => `${n} ${artist}`), ...pairs.slice(3, 4)])].slice(0, MOST_SEARCHES);
    const search = async (): Promise<boolean> => {
      const q = searches.shift();
      if (!q) return false;
      const more = ((await get("/search", { q })) ?? []) as Entry[];
      for (const entry of Array.isArray(more) ? more : []) {
        const id = entry.syncedLyrics ?? entry.plainLyrics ?? "";
        if (id && !seen.has(id)) { seen.add(id); entries.push(entry); }
      }
      return true;
    };
    /** The entry with the most of the words that were heard, however its lines are cut (D157); it stops looking once one fits well. Of those that fit alike the one with the most lines, and then one that is written the way the song's name is. */
    const best = async (ears: Heard[], piece = false): Promise<Fit | null> => {
      let found: Fit | null = null;
      for (let n = 0; ;) {
        for (; n < entries.length; n++) { const f = fit(entries[n], ears, piece); if (f && (!found || better(f, found))) found = f; }
        if ((found && (piece ? found.count >= PART.lines + 2 : found.sure >= 0.4)) || !(await search())) return found;
      }
    };
    /** A concert or a medley holds more than one song: a long part that none of these lines cover is looked for by itself. */
    const others = async (lines: Line[]): Promise<Line[]> => {
      const spans = lines.filter((l) => l.words).map((l) => [l.time - 1, l.words!.at(-1)!.at + 1]), free = (at: number) => !spans.some(([a, b]) => at > a && at < b);
      const parts: Heard[][] = [[]];
      let turn = 0;
      for (const h of heard) {
        const now = spans.filter(([a]) => a <= h.at).length;
        if (now !== turn) { parts.push([]); turn = now; }
        if (free(h.at) && (h.p ?? 1) >= 0.3) parts.at(-1)!.push(h);
      }
      const more: Line[] = [];
      for (const part of parts) {
        if (part.length < PART.words || part.at(-1)!.at - part[0].at < PART.seconds) continue;
        const its = await best(part, true), a = part[0].at - 3, b = part.at(-1)!.at + 3;
        if (its && its.count >= PART.lines) more.push(...its.lines.filter((l) => l.time >= Math.max(a, its.from) && l.time <= Math.min(b, its.to) && free(l.time)));
      }
      if (!more.length) return lines;
      return [...lines.filter((l) => l.words || !more.some((m) => m.words && l.time > m.time - 1.5 && l.time < m.words.at(-1)!.at + 0.3)), ...more].sort((a, b) => a.time - b.time);
    };
    const found = heard.length ? await best(heard) : null;
    // words that someone wrote for this very recording are better, when more of them is sung in it, or as much and none of their lines is lost
    const size = (lines: Line[]) => lines.reduce((n, l) => n + piecesOf(l.text).length, 0), much = (lines: Line[]) => size(lines.filter((l) => l.words));
    const [said, subtitles] = heard.length ? await Promise.all([from.said?.() ?? null, from.subtitles?.() ?? null]) : [null, null];
    let own: Line[] | null = null, typed: Line[] | null = null, forIt = false, had: Set<Line> | undefined;
    for (const written of [subtitles, ...lyricsIn(said ?? "").map((t) => roughly(t, heard))]) {
      const lines = written && align(written, heard, song.duration, sung), than = own ?? found?.lines ?? [], all = lines && everyLine(written, lines, sung);
      if (all && (much(lines) > much(than) * 1.1 || (much(lines) >= much(than) * 0.9 && size(all) > size(than) * 1.1))) { own = all; typed = written; forIt = written === subtitles; }
    }
    // line by line it lost many of them, but they were written for a recording as long, and those that were heard stand where the whole of it puts them: then none is left out (D149)
    const all = !own && found && song.duration && Math.abs((found.entry.duration ?? 0) - song.duration) <= 4 ? parseLyrics(found.entry.syncedLyrics!).timed! : null, many = (l: Line[]) => l.filter((x) => x.text).length;
    if (all && found && many(found.lines) < many(all) * 0.8) {
      const one = asOne(all, heard), those = found.lines.filter((l) => l.words);
      if (one && those.filter((l) => one.some((o) => o.text === l.text && Math.abs(o.time - l.time) < 1)).length >= those.length * 0.75) return { source: "lrclib", raw: toLrc(one) };
    }
    // no line of them is sure by itself, but all together they fit, and the song is as long: the singer is hard to understand, and the words are right
    if (!own && !found && heard.length && song.duration) for (const e of entries) {
      const timed = text(e.syncedLyrics) && Math.abs((e.duration ?? 0) - song.duration) <= 4 ? parseLyrics(e.syncedLyrics!).timed : null, one = timed && asOne(timed, heard);
      if (one) return { source: "lrclib", raw: toLrc(one) };
    }
    // what stands in its picture was written for this very recording. It goes before the published words where it explains a part that those do not, and the rest just as well
    // it is shown while it is sung: what stands there while only the band plays is a title, a greeting or an advert (D129)
    // one sign alone that was drawn, which nobody was heard to sing or with nothing sung near it, is an ornament or a countdown (D157). It is left out at the end, for a picture full of them is no lyrics
    const without = (lines: Line[], known: Line[] = []) => lines.filter((l) => l.words || !/^\P{L}*\p{Script=Han}\P{L}*$/u.test(l.text) || known.some((k) => k.text === l.text)
      || (heard.some((h) => Math.abs(h.at - l.time) < 3 && inSimple(h.text).includes(inSimple(l.text).replace(/\P{L}/gu, ""))) && lines.some((o) => o !== l && o.text && Math.abs(o.time - l.time) < 8)));
    const near = (at: number) => !sung || sung.some(([a, b]) => Math.min(b, at + 5) - Math.max(a, at - 1) > 0.5);
    const film = heard.length ? await from.pictured?.() ?? null : null;
    const stood = new Map<Line, string>(), onFilm = (film && spelled(film, heard))?.filter((l) => near(l.time)).map(({ parts, ...l }, i, all): Line => {
      const line = parts ? { ...l, text: sungOf(parts, l.time, Math.min(all[i + 1]?.time ?? Infinity, l.time + 8), heard).join(" ") } : l;
      stood.set(line, l.text);
      return line;
    }) ?? null;
    const drawn = onFilm && notTold(onFilm, align(onFilm, heard, song.duration, sung), heard, sung), sure = drawn && align(drawn, heard, song.duration, sung), its = sure ? sure.filter((l) => l.words) : [];
    if (own && typed && !forIt && drawn && typedFor(own, drawn, holesIn(own, sung).map((h) => h.part))) {      // its makers typed these words, and the picture says when each is sung (D155)
      const { lines, shown, had: its } = timesShown(typed, drawn, stood), again = align(lines, heard, song.duration, sung);
      forIt = true; had = its;
      if (again) own = whereShown(everyLine(lines, again, sung), shown);
    }
    const than = own ?? found?.lines ?? null, missing = than ? unexplained(than, sung, forIt) : 0;      // subtitles are written for this video and say when: a line of theirs that nobody understood is no gap (D150)
    let gap = missing > 0;
    if (than && gap && !had && drawn && sure && its.length >= drawn.length * 0.6) {
      const all = whereShown(everyLine(drawn, sure, sung), drawn), open = unexplained(all, sung, true), more = wordsIn(its, heard) / Math.max(1, wordsIn(than.filter((l) => l.words), heard));
      // it simply has more of all that is heard (D157), or as much of it and explains a good piece of that part (D158). With less of it, it only fills what is lacking: it was misread, or does not show it all (D167)
      if (open <= missing && more > 1 + ALIKE || open < missing * 0.7 && more >= 1 - ALIKE) { own = without(all); gap = false; }
    }
    // or it fills only what is lacking, where the singer is hardly understood
    const full = than && gap && drawn ? mended(than, drawn, holesIn(than, sung).map((h) => h.part), had) : null;
    if (full) gap = false;
    // what nobody wrote down is only shown when two listeners heard the same
    const other = heard.length && from.again ? await from.again() : undefined, second = other === undefined ? heard : [...(other ?? []), ...heard.filter((h) => h.by)];
    const whole = (source: "lrclib" | "video", known: Line[]): FoundLyrics => {
      const lines = source === "video" ? wholeOnes(once(known)) : once(known), full = filled(lines, heard, sung, second), unsure = other === null && toLrc(filled(lines, heard, sung)) !== toLrc(full), all = whereBoth(full, heard, other ?? null);
      return { source, raw: toLrc(all), ...(unsure && { unsure: true as const }), ...(gap && { gap: true as const }) };
    };
    if (full) return whole(own ? "video" : "lrclib", without(full, than!));
    if (own) return whole("video", await others(own));
    if (found) return whole("lrclib", await others(subtitles ? withMissing(found.lines, subtitles, sung) : found.lines));

    const named = (e: Entry) => {
      const its = fold(e.trackName ?? "");
      return e !== exact && names.some((n) => its === fold(n) || (its.includes(fold(n)) && fold(n).length > 3)) && fold(`${e.artistName} ${e.trackName}`).includes(fold(artist));
    };
    const same = () => text(entries.find((e) => named(e) && text(e.syncedLyrics) && song.duration && Math.abs((e.duration ?? 0) - song.duration) <= 2)?.syncedLyrics);
    if (!known) while (!same() && await search());
    // what fits nothing was heard badly; the same song at the same length is still the same song
    const words = known ?? same() ?? text(entries.find((e) => named(e) && text(e.plainLyrics))?.plainLyrics);
    if (words) {
      const placed = heard.length && !parseLyrics(words).timed ? timePlain(words, heard, song.duration, sung) : null;
      return { source: "lrclib", raw: placed ? toLrc(placed) : words };
    }
    // a picture has signs and titles too: it is only believed when most of what it says is sung, and enough of it
    if (drawn && sure && its.length >= 4 && much(sure) >= size(drawn) * 0.4) { const all = without(whereShown(everyLine(drawn, sure, sung), drawn)); gap = unexplained(all, sung) >= LASTING; return whole("video", all); }
    const clear = heard.filter((h) => (h.p ?? 1) >= 0.4), size30 = (l: Line[]) => l.reduce((n, x) => n + x.words!.length, 0) >= 30;
    if (clear.length < 30) return { source: "none", raw: null };
    if (!other) return { source: "heard", raw: toLrc(linesOf(clear)), ...(other === null && { unsure: true as const }) };
    const [told, says] = weighed(heard, second), sureIn = told.filter((h) => (h.p ?? 1) >= 0.4);
    const theirs = fromVersion(await from.versions?.() ?? [], told, song.duration, sung);
    if (theirs.length) {      // it says what was misheard; what only this version sings stays as it was heard
      const spans = theirs.map((l) => [l.time - 0.5, (l.words?.at(-1)!.at ?? l.time + piecesOf(l.text).length * 0.3) + 0.5]), alone = told.filter((h) => !spans.some(([a, b]) => h.at > a && h.at < b));
      // a word or two right beside one of them belong to it: it was misheard there
      const runs: Heard[][] = [];
      for (const h of alone) { const run = runs.at(-1), last = run?.at(-1); if (last && h.at - last.at < 1.5 && !spans.some(([a]) => a > last.at && a <= h.at)) run!.push(h); else runs.push([h]); }
      const own = new Set(runs.filter((r) => r.length > 2 || !spans.some(([a, b]) => r.at(-1)!.at > a - 1.5 && r[0].at < b + 0.7)).flat()), free = (h: Heard) => own.has(h);
      const all = [...theirs, ...bothHeard(told.filter(free), sureIn.filter(free), says)].sort((a, b) => a.time - b.time);
      return { source: "heard", raw: toLrc(all), ...(unexplained(all, sung) >= LASTING && { gap: true as const }) };
    }
    const sureOf = bothHeard(told, sureIn, says), lacks = unexplained(sureOf, sung) >= LASTING && { gap: true as const };
    return size30(sureOf) ? { source: "heard", raw: toLrc(sureOf), ...lacks } : { source: "none", raw: null };
  } catch {
    return null;
  }
}
