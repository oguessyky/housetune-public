/** What the listening AI does with a song: the singer is taken out, the words are heard, once more where only one listener heard them, those drawn into its video are read when nobody has published them, and the lyrics are put in time. */
export type Step = "part" | "hear" | "again" | "read" | "place" | "check";
export type Prepared = { id: string; title: string; artist: string };
/** `ready` of `total` are done, `waiting` were asked for, `left` have never been listened to. */
export type Counts = { on: boolean; away: boolean; total: number; ready: number; waiting: number; left: number };
export type Preparing = Counts & { /** One for each computer that works. */ now: (Prepared & { step: Step; elsewhere: boolean })[]; next: Prepared[]; done: Prepared[]; /** On another computer than the server. */ elsewhere: boolean };

export const doing = (step: Step) => ({ part: "taking the singer out", hear: "listening to the words", again: "listening once more, to be sure", read: "reading the words in its video", place: "putting the lyrics in time", check: "listening again to what somebody reported" })[step];

/** Who does it, when the server and a computer that helps both work; else there is nothing to tell apart. */
export const whoDoes = (now: { elsewhere: boolean }[], one: { elsewhere: boolean }): string => (now.some((n) => n.elsewhere !== one.elsewhere) ? (one.elsewhere ? ", on a computer that helps" : ", on this server") : "");

export function stateOf({ away, total, ready, waiting }: Counts): string {
  if (!total) return "There are no songs yet.";
  if (ready >= total) return "Every song is ready.";
  const said = `${ready} of ${total} ${total === 1 ? "song is" : "songs are"} ready.`;
  if (away && waiting) return `${said} The listener is not answering just now. The rest goes on when it is back.`;
  return waiting ? said : `${said} ${total - ready} ${total - ready === 1 ? "was" : "were"} not asked for yet.`;
}
/** The same in a few words, for a row of Settings. */
export function shortly({ away, total, ready, waiting }: Counts): string {
  if (!total) return "No songs yet";
  return ready >= total ? "All ready" : `${ready} of ${total} ready${away && waiting ? ", paused" : ""}`;
}
/** Whether the page asks again by itself: as long as songs wait. One that is away comes back without a word, so then too. */
export const looksAgain = (now: Counts | null) => !!now?.waiting;

/** Whether the lyrics of a song are synced to its sound: worked on now, waiting for it, never asked for ("none"), or null when there is nothing left to do. */
export type Sync = "working" | "waiting" | "none" | null;
export const SYNC: Record<NonNullable<Sync>, string> = { working: "Syncing the lyrics", waiting: "Lyrics wait for sync", none: "Lyrics not synced" };
export const syncOf = ({ on, working, listen, heard }: { on: boolean; working: boolean; listen: boolean; heard: boolean }): Sync => (!on ? null : working ? "working" : listen ? "waiting" : heard ? null : "none");
