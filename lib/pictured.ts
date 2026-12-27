import type { Subtitle } from "./caption.ts";
import { inSimple, isSimple } from "./simple.ts";

// Words that are drawn into a video's picture (D78). The AI says what is written where, twice a second; here that becomes
// the lines somebody put there: without marks and signs, each once, as it was read best.

export type Box = [x: number, y: number, wide: number, high: number, text: string, sure: number];
export type Seen = { every: number; seen: [at: number, boxes: Box[]][] };

export function seenIn(answer: unknown): Seen {
  const { every, seen } = (answer ?? {}) as { every?: unknown; seen?: unknown };
  if (typeof every !== "number" || !(every > 0) || !Array.isArray(seen)) throw new Error("the answer has no pictures");
  return { every, seen: seen.slice(0, 20_000).map((s): Seen["seen"][number] => {
    const [at, boxes] = s as [unknown, unknown];
    if (!Number.isFinite(at) || !Array.isArray(boxes)) throw new Error("a picture is not one");
    return [at as number, boxes.slice(0, 40).map((b): Box => {
      const [x, y, w, h, text, sure] = b as unknown[];
      if (![x, y, w, h, sure].every(Number.isFinite) || typeof text !== "string") throw new Error("a text is not one");
      return [x, y, w, h, text.slice(0, 200), sure] as Box;
    })];
  }) };
}

const LETTERS: Record<string, RegExp> = { ja: /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]/gu, zh: /\p{Script=Han}/gu, ko: /\p{Script=Hangul}/gu };
const fold = (text: string) => text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
/** Signs that are read now the traditional and now the simple way are the same ones. */
const pieces = (text: string, dense: boolean) => (dense ? [...inSimple(fold(text))] : text.normalize("NFKC").toLowerCase().split(/[^\p{L}\p{N}']+/u).filter(Boolean));

/** How much two texts have in common, in order: of the shorter one, so the start of a line is like all of it. */
function common(a: string[], b: string[]): number {
  let row = new Array<number>(b.length + 1).fill(0);
  for (const x of a) { const next = [0]; b.forEach((y, j) => next.push(x === y ? row[j] + 1 : Math.max(row[j + 1], next[j]))); row = next; }
  return row[b.length] / Math.max(1, Math.min(a.length, b.length));
}

/** The same for words with spaces between them, of which some are lost when a picture is blurred: then their letters tell. */
function alike(a: string[], b: string[]): number {
  const [one, other] = [a, b].map((t) => [...t.join("").replaceAll("'", "")]), letters = Math.min(one.length, other.length) >= Math.max(one.length, other.length) * 0.6 ? common(one, other) : 0;
  return Math.max(common(a, b), letters >= 0.8 ? letters : 0);
}

const SURE = 0.6, ALIKE = 0.6, APART = 1, TOGETHER = 0.75, STANDS = 15, SHARE = 0.3;
type Track = { from: number; to: number; x: number; y: number; wide: number; high: number; is: string[]; read: Map<string, number> };

/** What a channel says of itself, and nobody sings: to subscribe, to like it, to follow it somewhere (D129). */
const CALLS = new RegExp([
  "[訂订][閱阅].{0,6}([頻频]道|更多|[點点][贊赞讚])|[頻频]道.{0,4}[訂订][閱阅]|[點点][贊赞讚].{0,6}([訂订][閱阅]|[關关]注|[轉转][發发]|收藏)|[關关]注.{0,6}([頻频]道|[點点][贊赞讚]|[訂订][閱阅]|公[眾众][號号])|收[聽听]更多",
  "\\bsubscribe\\b.*\\b(channel|more|like|button)\\b|\\b(channel|like|please)\\b.*\\bsubscribe\\b|\\bfollow (me|us) on\\b|https?:|www\\.|\\.com\\b",
  "チャンネル.{0,3}登録|高評価.{0,4}(お願い|よろしく)|구독.{0,4}(좋아요|알림|부탁|눌러)|채널.{0,3}구독"].join("|"), "i");

/** Who wrote a song and who sings it: that is written, and not sung (D141). */
const CREDITS = new RegExp(["(作[词詞曲]|[编編]曲|填[词詞]|[词詞]曲|演唱者?|[歌唱]手|混音|制作人?|製作人?|和[声聲]|歌唱?|作詞作曲|작[사곡]|편곡|노래)\\s*[:：]",
  "^\\W*(lyrics?|music|words|vocals?|vocalist|singer|composer|lyricist|arranger|arrangement|producer|mix(ing)?|(composed|written|arranged|produced|performed|sung|lyrics?|music|words|vocals?) by)\\s*[:：]",
  "^\\W*(lyrics?|music|composed|arranged)( (&|and) \\w+)? by\\b"].join("|"), "i");

/** Texts that stand at one place for much of the video, however differently they are read: a mark, such as a channel's name (D128). */
function marksIn(seen: Seen["seen"], every: number): (box: Box) => boolean {
  type Place = { x: number; y: number; signs: string[]; n: number; last: number };
  const places: Place[] = [], middle = ([x, y, wide, high]: Box) => [x + wide / 2, y + high / 2];
  const at = (box: Box) => {
    const [x, y] = middle(box), signs = [...fold(box[4])];
    return places.find((p) => Math.abs(p.x - x) < 0.04 && Math.abs(p.y - y) < 0.03 && Math.min(p.signs.length, signs.length) >= Math.max(p.signs.length, signs.length) * 0.5 && common(p.signs, signs) >= 0.75);
  };
  for (const [when, boxes] of seen) for (const box of boxes) {
    const place = at(box), signs = [...fold(box[4])];
    if (!signs.length) continue;
    if (!place) { const [x, y] = middle(box); places.push({ x, y, signs, n: 1, last: when }); } else if (place.last !== when) { place.n++; place.last = when; }
  }
  return (box) => { const place = at(box); return !!place && place.n > seen.length * SHARE && place.n * every > STANDS; };
}

/**
 * Subtitles stand in one row, in letters of one size. Where most of what is written does, a text elsewhere is left out: it is on a stage, a wall or a
 * shirt. Another row that has a good part as many of them is one as well.
 */
function inRows(all: Track[]): Track[] {
  const long = (t: Track) => t.to - t.from, middle = (t: Track) => t.y + t.high / 2, beside = (a: Track, b: Track) => Math.abs(middle(a) - middle(b)) < 0.03 && Math.max(a.high, b.high) < Math.min(a.high, b.high) * 1.6;
  const rows: Track[][] = [], left = new Set(all);
  while (left.size) {
    const row = [...left].map((t) => [...left].filter((o) => beside(t, o))).sort((a, b) => b.reduce((n, t) => n + long(t), 0) - a.reduce((n, t) => n + long(t), 0))[0];
    rows.push(row); for (const t of row) left.delete(t);
  }
  const time = (row: Track[]) => row.reduce((n, t) => n + long(t), 0), whole = time(all), main = rows[0];
  if (!main || main.length < 8 || time(main) < whole * 0.45) return all;
  const kept = new Set(rows.filter((r) => time(r) >= time(main) * 0.4 && r.length >= main.length * 0.4).flat());
  return all.filter((t) => kept.has(t));
}

/** Words of one line that a picture was read in, put together: they stand next to each other, no farther apart than words do. */
function joined(boxes: Box[]): Box[] {
  const out: Box[] = [];
  for (const b of [...boxes].sort((a, b) => a[0] - b[0])) {
    const i = out.findIndex(([x, y, wide, high, text]) => Math.abs(y + high / 2 - b[1] - b[3] / 2) < Math.max(high, b[3]) * 0.4 && Math.max(high, b[3]) < Math.min(high, b[3]) * 1.8 && Math.abs(b[0] - x - wide) < (wide / Math.max(1, text.length)) * 2
      && alike(pieces(text, false), pieces(b[4], false)) < 0.8);      // a blurred copy is not the rest of it
    if (i < 0) { out.push(b); continue; }
    const [x, y, , high, text, sure] = out[i], top = Math.min(y, b[1]);
    out[i] = [x, top, b[0] + b[2] - x, Math.max(y + high, b[1] + b[3]) - top, `${text} ${b[4]}`, Math.min(sure, b[5])];
  }
  return out;
}

const mixed = new WeakSet<Box>();
/** A line that goes from Latin letters into other ones is read as several texts. Those that stand right beside it are part of it (D164). */
function besides(boxes: Box[], fine: (b: Box) => boolean, ours: (text: string) => boolean): Box[] {
  const english = boxes.filter((b) => fine(b) && /\p{Script=Latin}/u.test(b[4]) && !/[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(b[4])), latin = new Set(joined(english));
  return boxes.filter((b) => !english.includes(b)).map((b) => {
    if (!fine(b) || !ours(b[4])) return b;
    let line = b;
    for (let found = true; found;) {
      found = false;
      for (const l of latin) {
        const [x, y, wide, high, text, sure] = line, before = l[0] < x, far = before ? x - l[0] - l[2] : l[0] - x - wide, tall = Math.max(high, l[3]);
        if (Math.abs(y + high / 2 - l[1] - l[3] / 2) >= tall * 0.4 || tall >= Math.min(high, l[3]) * 1.8 || Math.abs(far) >= (b[2] / [...fold(b[4])].length) * 0.8) continue;
        const top = Math.min(y, l[1]), left = Math.min(x, l[0]);
        line = [left, top, Math.max(x + wide, l[0] + l[2]) - left, Math.max(y + high, l[1] + l[3]) - top, before ? `${l[4]} ${text}` : `${text} ${l[4]}`, Math.min(sure, l[5])];
        mixed.add(line); latin.delete(l); found = true;
      }
    }
    return line;
  });
}

/** `parts` are the texts it was put together from, when there is more than one: some may be signs that nobody sings. */
export type Drawn = Subtitle & { parts?: string[] };

const OTHERS = 6;          // lines in a row, before a song goes on in another language
/**
 * The lines that are written in a video's picture in the language that is sung. Some songs go on in another one (D142): its lines are there too where several
 * follow each other and none of the first language stands beside them. A translation stands beside them all.
 */
export function writtenIn(seen: Seen, language: string): Drawn[] {
  const main = linesIn(seen, language), dense = language in LETTERS || language === "yue";
  const [ja, zh, ko] = dense ? [] : ["ja", "zh", "ko"].map((l) => linesIn(seen, l)), kana = ja?.filter((l) => /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(l.text)).length ?? 0;
  const other = dense ? linesIn(seen, "en") : kana > ja.length * 0.3 ? ja : zh.length >= ko.length ? zh : ko;
  const runs: Drawn[][] = [[]];
  for (const l of [...main.map((l) => ({ l, main: true })), ...other.map((l) => ({ l, main: false }))].sort((a, b) => a.l.from - b.l.from)) {
    if (l.main || main.some((m) => m.from < l.l.to + 0.5 && m.to > l.l.from - 0.5)) runs.push([]); else runs.at(-1)!.push(l.l);
  }
  const more = runs.filter((r) => r.length >= OTHERS).flat();
  return more.length ? [...main, ...more].sort((a, b) => a.from - b.from) : main;
}

function linesIn({ every, seen: every_ }: Seen, language: string): Drawn[] {
  const all = every_.map(([at, boxes]): Seen["seen"][number] => [at, boxes.filter((b) => !CREDITS.test(b[4]))]);
  const letters = LETTERS[language === "yue" ? "zh" : language] ?? /\p{Script=Latin}/gu, dense = language in LETTERS || language === "yue";
  const ours = (text: string) => { const all = text.match(/\p{L}/gu)?.length ?? 0, its = text.match(letters)?.length ?? 0; return its >= (dense ? 1 : 3) && its >= all * 0.6; };
  const marked = marksIn(all, every), seen = all.map(([at, boxes]): Seen["seen"][number] => [at, dense ? besides(boxes, (b) => b[5] >= SURE && !marked(b) && !CALLS.test(b[4]), ours) : joined(boxes)]);
  const often = new Map<string, number>();
  for (const [, boxes] of seen) for (const text of new Set(boxes.map((b) => fold(b[4])))) often.set(text, (often.get(text) ?? 0) + 1);

  const mark = marksIn(seen, every), open: Track[] = [], done: Track[] = [];
  for (const [at, boxes] of seen) {
    const taken = new Set<Track>();
    for (const box of boxes) {
      const [x, y, wide, high, text, sure] = box;
      if (sure < SURE || CALLS.test(text) || mark(box) || !(mixed.has(box) || ours(text)) || (often.get(fold(text))! > seen.length * SHARE && often.get(fold(text))! * every > STANDS)) continue;
      const is = pieces(text, dense);
      if (!is.length) continue;
      // the same text in the picture before: near there, or anywhere when it moves
      const [near] = open.filter((t) => !taken.has(t)).map((t) => ({ t, like: dense ? common(t.is, is) : alike(t.is, is), far: Math.hypot(t.x - x, t.y - y) })).filter((o) => o.like >= ALIKE).sort((a, b) => b.like - a.like || a.far - b.far);
      let track = near?.t;
      if (!track) { track = { from: at, to: at, x, y, wide, high, is, read: new Map() }; open.push(track); }
      taken.add(track);
      track.to = at + every;
      track.read.set(text, (track.read.get(text) ?? 0) + sure);
      if (is.length > track.is.length) Object.assign(track, { is, x, y, wide, high });
    }
    for (let i = open.length - 1; i >= 0; i--) if (at - open[i].to >= APART) done.push(...open.splice(i, 1));
  }
  /** As it was read best: of the longest readings the one that was read most often and most surely. */
  const best = ({ read }: Track) => {
    const all = [...read].map(([text, n]) => ({ text, n, long: pieces(text, dense).length })), weigh = all.reduce((s, r) => s + r.n, 0);
    // a line that comes bit by bit is short for a while; one odd long reading is not the line
    const long = Math.max(...all.filter((r) => all.filter((o) => o.long >= r.long).reduce((s, o) => s + o.n, 0) >= Math.min(1.4, weigh * 0.5)).map((r) => r.long));
    return all.filter((r) => r.long === long).sort((a, b) => b.n - a.n)[0].text.trim();
  };
  const shown = inRows([...done, ...open].filter((t) => t.to - t.from < STANDS * 1.4 && (t.to - t.from > every || [...t.read.values()][0] >= 0.85))).sort((a, b) => a.from - b.from || a.y - b.y);
  // a piece of a line, drawn once more beside it or a moment before, is not sung once more
  const its = shown.map((t) => pieces(best(t), dense)), piece = (a: string[], b: string[], meet: boolean) => common(a, b) >= (dense ? 0.8 : 1) || (!dense && meet && alike(a, b) >= 0.8);
  const meet = (a: Track, b: Track) => a.from < b.to && a.to > b.from;
  const tracks = shown.filter((t, i) => !shown.some((o, k) => k !== i && o.from < t.to + APART && o.to > t.from - APART && (its[k].length > its[i].length || (its[k].length === its[i].length && k < i && meet(o, t))) && piece(its[i], its[k], meet(o, t))));

  const lines: { from: number; to: number; its: Track[] }[] = [];
  for (const t of tracks) {
    const line = lines.at(-1);
    if (line && t.from - line.from <= TOGETHER && t.from < line.to) { line.its.push(t); line.to = Math.max(line.to, t.to); } else lines.push({ from: t.from, to: t.to, its: [t] });
  }
  const put = lines.map(({ from, to, its }): Drawn => {
    const rows: Track[][] = [];
    for (const t of [...its].sort((a, b) => a.y + a.high / 2 - b.y - b.high / 2)) {
      const row = rows.at(-1), last = row?.at(-1);
      if (last && Math.abs(last.y + last.high / 2 - t.y - t.high / 2) < Math.max(last.high, t.high) * 0.7) row!.push(t); else rows.push([t]);
    }
    // a line with a space in it is found as two texts: they come and go together, and stand hardly farther apart than its signs do
    const one = (a: Track, b: Track) => Math.abs(a.from - b.from) <= every && Math.abs(a.to - b.to) <= every && Math.abs(a.high - b.high) < Math.max(a.high, b.high) * 0.35 && b.x - a.x - a.wide < (a.wide / a.is.length) * (dense ? 1.5 : 0.5);
    const parts = rows.flatMap((r) => r.sort((a, b) => a.x - b.x).reduce<{ last: Track; text: string }[]>((all, t) => { const before = all.at(-1); if (before && one(before.last, t)) { before.last = t; before.text += ` ${best(t)}`; } else all.push({ last: t, text: best(t) }); return all; }, []).map((p) => p.text)).map((text) => text.replace(/^[\s\-–—_~·•|]+|[\s\-–—_~·•|]+$/g, "")).filter(Boolean);
    return { from, to, text: parts.join(" "), ...(parts.length > 1 && { parts }) };
  });
  const plain = (language === "zh" || language === "yue") && isSimple(put.map((l) => l.text).join(""));      // written like most of it is
  return plain ? put.map((l) => ({ ...l, text: inSimple(l.text), ...(l.parts && { parts: l.parts.map(inSimple) }) })) : put;
}
