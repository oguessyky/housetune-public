import type { Song } from "./songs.ts";

// What plays next, in two parts: songs someone added by hand, and then the rest of the list the song
// was picked from. Added songs come first and are not lost when another list is started.

/** `liked`: chosen for whoever listens, and not from a list they picked. `wish`: asked for by a guest of the party, `who`. */
export type Entry = { song: Song; key: number; liked?: boolean; wish?: string; who?: string };
export type Queue = {
  past: Entry[]; now: Entry | null; added: Entry[]; rest: Entry[];
  byHand: boolean;             // whether the one playing was added, so going back puts it where it was
  next: string | null;         // where the list goes on, when there is more of it than is here
  playlist: string | null;     // null for all music
  name?: string;               // what the list is called, when it is a playlist
};
export const EMPTY: Queue = { past: [], now: null, added: [], rest: [], byHand: false, next: null, playlist: null };

let last = 0;
const entry = (song: Song): Entry => ({ song, key: ++last });
export const entries = (songs: Song[], liked = false): Entry[] => songs.map((s) => (liked ? { ...entry(s), liked } : entry(s)));
export const upNext = (q: Queue): Entry[] => [...q.added, ...q.rest];

export function from(songs: Song[], chosen: Song, list: { next: string | null; playlist: string | null; name?: string }, before: Queue = EMPTY): Queue {
  const at = songs.findIndex((s) => s.id === chosen.id);
  return { ...list, name: list.name, past: [...before.past, ...(before.now ? [before.now] : [])].slice(-100), now: entry(chosen), added: before.added, byHand: false,
    rest: entries(songs.slice(at + 1)) };
}
export const playNext = (q: Queue, song: Song): Queue => ({ ...q, added: [entry(song), ...q.added] });
export const addLast = (q: Queue, song: Song): Queue => ({ ...q, added: [...q.added, entry(song)] });

export type Wish = { id: string; song: Song; who: string };
/** Puts what the guests of a party asked for among the added songs, in the order it is told. What was added here keeps its place.
 *  `singing`: the wish that is sung now, which a reload forgot. The queue itself when nothing changes. */
export function withWishes(q: Queue, wishes: Wish[], singing: Wish | null = null): Queue {
  const now = q.now && !q.now.wish && singing?.song.id === q.now.song.id ? { ...q.now, wish: singing.id, who: singing.who } : q.now;
  const been = new Set([now, ...q.past].map((e) => e?.wish)), had = new Map([...q.added, ...q.rest].map((e) => [e.wish, e]));      // the server may be a moment behind
  const left = wishes.filter((w) => !been.has(w.id)).map((w) => had.get(w.id) ?? { ...entry(w.song), wish: w.id, who: w.who });
  const added = q.added.flatMap((e) => (e.wish ? left.splice(0, 1) : [e])).concat(left), rest = q.rest.filter((e) => !e.wish);
  return now === q.now && rest.length === q.rest.length && added.length === q.added.length && added.every((e, i) => e === q.added[i]) ? q : { ...q, now, added, rest };
}

/** On to the next one, or null when there is none. */
export function onward(q: Queue): Queue | null {
  const byHand = q.added.length > 0, [now, ...left] = byHand ? q.added : q.rest;
  return now ? { ...q, [byHand ? "added" : "rest"]: left, now, byHand, past: [...q.past, ...(q.now ? [q.now] : [])].slice(-100) } : null;
}
export function back(q: Queue): Queue | null {
  const now = q.past.at(-1);
  if (!now) return null;
  const part = q.byHand ? "added" : "rest";
  return { ...q, past: q.past.slice(0, -1), now, byHand: false, [part]: [...(q.now ? [q.now] : []), ...q[part]] };
}
/** Straight to one further on; the ones before it in the list are passed over. */
export function jumpTo(q: Queue, key: number): Queue | null {
  const added = q.added.findIndex((e) => e.key === key), rest = q.rest.findIndex((e) => e.key === key);
  if (added < 0 && rest < 0) return null;
  if (added >= 0) return onward({ ...q, added: q.added.slice(added) });
  // songs added by hand are not passed over by going further on in the list
  return { ...onward({ ...q, added: [], rest: q.rest.slice(rest) })!, added: q.added };
}
export const takeOut = (q: Queue, key: number): Queue =>
  ({ ...q, added: q.added.filter((e) => e.key !== key), rest: q.rest.filter((e) => e.key !== key) });

export function moveTo(q: Queue, key: number, to: number): Queue {
  const list = upNext(q), at = list.findIndex((e) => e.key === key);
  if (at < 0 || at === to || to < 0 || to >= list.length) return q;
  const [moved] = list.splice(at, 1);
  list.splice(to, 0, moved);
  // one that is put among the added ones becomes one of them, and one taken out of there no longer is
  const was = at < q.added.length, count = q.added.length + (was ? (to < q.added.length ? 0 : -1) : to < q.added.length ? 1 : 0);
  return { ...q, added: list.slice(0, count), rest: list.slice(count) };
}

export function shuffled(q: Queue, songs: Song[]): Queue {
  const mixed = songs.filter((s) => s.id !== q.now?.song.id);
  for (let i = mixed.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [mixed[i], mixed[j]] = [mixed[j], mixed[i]]; }
  return { ...q, rest: entries(mixed), next: null };
}

/** Whether pressing next leads anywhere. */
export const follows = (q: Queue, repeat: "off" | "all" | "one"): boolean => !!q.now && (upNext(q).length > 0 || !!q.next || repeat === "all");
type At = { song: string; at: number } | null;
/** The link an address opens, unless it is only the page's own one after a reload: then it goes on where it was. */
export const opened = ({ link, own, last }: { link: At; own: boolean; last: At }): At => (own && link?.song === last?.song ? null : link);
/** After a reload: a link that someone opened waits, and what was playing goes on. */
export const goesOn = ({ playing, link, last }: { playing: string | null; link: At; last: At }) => playing === "on" && !link && !!last;
