import { randomInt } from "node:crypto";
import { LONG, SIGNS, codeIn } from "./party-code.ts";

// The rules of a party (D87): its code, and whose turn it is.

export { codeIn };
export const newPartyCode = () => Array.from({ length: LONG }, () => SIGNS[randomInt(SIGNS.length)]).join("");

/** How many songs of one guest may wait, and how many guests there may be. */
export const MOST_WISHES = 5, MOST_GUESTS = 60;
export type Turn = { id: string; guest: string; at: number; /** where the screen put it by hand */ place: number | null };

/** In turns: everybody's first song, then everybody's second. Of the first ones, whoever has not sung for longest is next.
 *  What was moved on the screen comes before, as it was put. */
export function inTurn<T extends Turn>(wishes: T[], sang: Map<string, number>): T[] {
  const put = wishes.filter((w) => w.place !== null).sort((a, b) => a.place! - b.place!), had = new Map<string, number>();
  const free = wishes.filter((w) => w.place === null).sort((a, b) => a.at - b.at).map((w) => { const round = had.get(w.guest) ?? 0; had.set(w.guest, round + 1); return { w, round, last: sang.get(w.guest) ?? 0 }; });
  return [...put, ...free.sort((a, b) => a.round - b.round || a.last - b.last || a.w.at - b.w.at).map((f) => f.w)];
}
