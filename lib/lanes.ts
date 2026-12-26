// Who does which song, when more than one computer helps (D108). It knows nothing of songs or computers, so it can be tried by itself.

export type Lanes<Where extends { at: string }> = {
  /** The next song that nobody works on, or null. */
  song: (going: string[]) => Promise<string | null>;
  /** Who can take it: none of those that work, and none that just went away. */
  place: (going: string[], out: string[]) => Promise<Where | null>;
  /** Another song for the one that was found, or null when it is to leave the rest to those that work. Without it, it takes the next one. */
  instead?: (where: Where, going: string[], next: string) => Promise<string | null> | string | null;
  /** False when that computer went away before it was done. */
  work: (song: string, where: Where) => Promise<boolean>;
  /** How often to look for one that was turned on while others work, and for how long one that went away is left alone. */
  look?: number; rest?: number;
};

/**
 * The song for the server's own AI while quicker computers work (D151): the last one that waits, so it is not in their way. The one that somebody has open, the
 * first of `first`, is left to them: it is ready sooner when it waits for one of those.
 */
export const fromTheBack = (waiting: string[], going: string[], first: string[]): string | null => waiting.findLast((id) => !going.includes(id) && id !== first[0]) ?? null;

/** Gives songs out until none is left ("done"), or nobody is there to take one ("away"). */
export async function shareOut<Where extends { at: string }>({ song, place, instead, work, look = 5000, rest = 300_000 }: Lanes<Where>): Promise<"done" | "away"> {
  const going = new Map<string, { at: string; over: Promise<void> }>(), out = new Map<string, number>();
  let fault: { is: unknown } | null = null;
  for (;;) {
    const next = fault ? null : await song([...going.keys()]);
    const where = next ? await place([...going.values()].map((g) => g.at), [...out].filter(([, until]) => until > Date.now()).map(([at]) => at)) : null;
    const its = next && where && instead ? await instead(where, [...going.keys()], next) : next;
    if (its && where) {
      const over = work(its, where).then((done) => { if (!done) out.set(where.at, Date.now() + rest); }, (e) => { fault ??= { is: e }; }).finally(() => going.delete(its));
      going.set(its, { at: where.at, over });
      continue;
    }
    if (!going.size) { if (fault) throw (fault as { is: unknown }).is; return next ? "away" : "done"; }
    let timer: ReturnType<typeof setTimeout>;
    await Promise.race([...[...going.values()].map((g) => g.over), new Promise<void>((r) => { timer = setTimeout(r, look); })]).finally(() => clearTimeout(timer));
  }
}
