import type { Asked } from "./requests.ts";

// Who asked for which song (D173), for the admin. No server parts in here.

export type Is = "waiting" | "coming" | "here" | "failed" | "refused";
export type AskedSong = { key: string; name: string; song: string | null; cover: boolean; is: Is; /** The first one first. */ by: { id: string; person: string; who: string; at: string }[] };

const isOf = (r: Asked): Is => (r.state !== "taken" ? r.state : r.song ? "here" : r.failed ? "failed" : "coming");
const ORDER: Is[] = ["waiting", "here", "coming", "failed", "refused"];      // what is told of a song when it was answered more than once
const plain = (text: string) => text.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");

/** Each song once, with everybody who asked for it: what waits for an answer first, then the one that was asked for last. `person`: only what this one asked for. */
export function songsAsked(all: Asked[], person: string | null = null): AskedSong[] {
  const songs = new Map<string, Asked[]>();
  for (const r of all) { const key = r.song ?? r.video ?? plain(r.said); songs.set(key, [...(songs.get(key) ?? []), r]); }
  const time = (r: { at: string }) => Date.parse(r.at), last = (s: AskedSong) => Math.max(...s.by.map(time));
  return [...songs].filter(([, its]) => !person || its.some((r) => r.person === person)).map(([key, its]): AskedSong => {
    const by = [...its].sort((a, b) => time(a) - time(b)), named = by.find((r) => r.title);
    return { key, name: named?.title ?? by.find((r) => r.named)?.named ?? by[0].said.trim().replace(/^https?:\/\/(www\.)?/, ""), song: by.find((r) => r.song)?.song ?? null, cover: by.some((r) => r.cover), is: ORDER.find((is) => by.some((r) => isOf(r) === is))!, by: by.map(({ id, person, who, at }) => ({ id, person, who, at })) };
  }).sort((a, b) => Number(b.is === "waiting") - Number(a.is === "waiting") || last(b) - last(a));
}
/** Who asked for something, by name, and for how many. */
export function askedBy(all: Asked[]): { person: string; who: string; many: number }[] {
  const people = new Map<string, { person: string; who: string; many: number }>();
  for (const { person, who } of all) people.set(person, { person, who, many: (people.get(person)?.many ?? 0) + 1 });
  return [...people.values()].sort((a, b) => a.who.localeCompare(b.who));
}
