// What someone likes to hear, learned from what they play to its end and what they leave (D58). No server parts in
// here. A song is described by a few numbers, each from what was played before it, and how much each of them counts is
// learned too: for one person it is the artist, for another how a song sounds.

/** `sound`: tempo, low, middle and high sounds, and width, each 0 to 1. `lists`: the playlists it is in. */
export type Facts = { artists: string[]; language: string | null; sound: number[] | null; lists: string[] };
/** `liked`: 0, left at once, to 1, heard to its end. */
export type Play = { song: string; at: number; liked: number };

/** How much a song was liked, by how many of its seconds were heard. */
export const likedOf = (heard: number, length: number) => { const part = heard / Math.max(1, length); return part >= 0.85 ? 1 : part <= 0.05 ? 0 : Math.min(1, (part - 0.05) / 0.7); };

const DAY = 86400_000, HALF = 60 * DAY, STEP = 0.12, HOLD = 0.004, ROUNDS = 3;
type Sum = { n: number; liked: number };
/** What counts before anything is learned. The order is that of `see`. */
const FIRST = [0, 1.6, 1.2, 1.2, 0.5, 1, 0.5, 0.2, -1.4];
const even = (s: Sum | undefined, sure: number) => (s ? (s.liked + sure * 0.5) / (s.n + sure) - 0.5 : 0) * 2;      // -1 to 1, and near 0 while little is known
const near = (a: number[], b: number[]) => Math.exp(-6 * a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0));

export class Taste {
  #facts: Map<string, Facts>;
  #weigh = [...FIRST];
  #songs = new Map<string, Sum & { at: number }>(); #artists = new Map<string, Sum>(); #languages = new Map<string, Sum>(); #after = new Map<string, Sum>();
  #sounds: { sound: number[]; liked: number; at: number }[] = [];
  constructor(facts: Map<string, Facts>) { this.#facts = facts; }

  /** Everything that was played, oldest first. */
  learn(plays: Play[]): void {
    const end = plays.at(-1)?.at ?? 0;
    for (let round = 0; round < ROUNDS; round++) {
      this.#songs.clear(); this.#artists.clear(); this.#languages.clear(); this.#after.clear(); this.#sounds = [];
      let before: Play | null = null;
      for (const play of plays) {
        const facts = this.#facts.get(play.song);
        if (!facts) continue;
        const weight = 0.5 ** ((end - play.at) / HALF), after = before && play.at - before.at < 1800_000 ? before.song : null, seen = this.#see(play.song, after, play.at);
        const off = play.liked - 1 / (1 + Math.exp(-this.#sum(seen)));
        this.#weigh = this.#weigh.map((w, i) => w + STEP * weight * off * seen[i] - HOLD * (w - FIRST[i]));
        this.#keep(play, facts, after, weight);
        before = play;
      }
    }
  }

  #keep({ song, at, liked }: Play, facts: Facts, after: string | null, weight: number) {
    const add = <K,>(to: Map<K, Sum>, key: K) => { const s = to.get(key) ?? { n: 0, liked: 0 }; to.set(key, { n: s.n + weight, liked: s.liked + weight * liked }); };
    const mine = this.#songs.get(song) ?? { n: 0, liked: 0, at: 0 };
    this.#songs.set(song, { n: mine.n + weight, liked: mine.liked + weight * liked, at });
    for (const a of facts.artists) add(this.#artists, a);
    if (facts.language) add(this.#languages, facts.language);
    if (after) add(this.#after, `${after} ${song}`);
    if (facts.sound) { this.#sounds.push({ sound: facts.sound, liked, at }); if (this.#sounds.length > 200) this.#sounds.shift(); }
  }

  /** The song in numbers, for someone who has just heard `after`. */
  #see(id: string, after: string | null, now: number): number[] {
    const f = this.#facts.get(id)!, last = after ? this.#facts.get(after) : undefined, mine = this.#songs.get(id);
    const artist = f.artists.length ? Math.max(...f.artists.map((a) => even(this.#artists.get(a), 1.5))) : 0;
    let like = 0, all = 0.6;                                    // the played songs that sound like it: were they liked?
    if (f.sound) for (const s of this.#sounds) { const by = near(f.sound, s.sound); like += by * (s.liked - 0.5) * 2; all += by; }
    return [1, artist, even(mine, 1), like / all, f.language ? even(this.#languages.get(f.language), 4) : 0,
      after ? even(this.#after.get(`${after} ${id}`), 1) : 0, last?.lists.some((l) => f.lists.includes(l)) ? 1 : 0,
      last?.sound && f.sound ? near(last.sound, f.sound) : 0, mine ? Math.exp(-(now - mine.at) / DAY) : 0];
  }
  #sum = (seen: number[]) => seen.reduce((s, v, i) => s + v * this.#weigh[i], 0);
  score(id: string, after: string | null, now: number): number { return this.#facts.has(id) ? this.#sum(this.#see(id, after, now)) : 0; }
  artistOf(id: string): string { return this.#facts.get(id)?.artists[0] ?? ""; }
  /** Whom they like most, for the settings to say. */
  favourites(n: number): string[] { return [...this.#artists].filter(([, s]) => s.n >= 1.5 && even(s, 1.5) > 0.2).sort((a, b) => even(b[1], 1.5) * Math.sqrt(b[1].n) - even(a[1], 1.5) * Math.sqrt(a[1].n)).slice(0, n).map(([a]) => a); }
}

/** The next songs. A little chance is in it, so that it is not the same few each time and new songs are tried. */
export function chooseNext(taste: Taste, songs: string[], { after, not, n, now, random = Math.random }: { after: string | null; not: string[]; n: number; now: number; random?: () => number }): string[] {
  const left = songs.filter((id) => !not.includes(id)).map((id) => ({ id, by: taste.score(id, after, now) * 1.6 - Math.log(-Math.log(Math.min(1 - 1e-9, Math.max(1e-9, random())))) })).sort((a, b) => b.by - a.by);
  const next: string[] = [];
  let [one, two] = [after ? taste.artistOf(after) : "", ""];
  while (next.length < n && left.length) {
    const at = left.findIndex(({ id }) => !(one && one === two && taste.artistOf(id) === one)), [{ id }] = left.splice(Math.max(0, at), 1);
    next.push(id);
    two = one; one = taste.artistOf(id);
  }
  return next;
}
