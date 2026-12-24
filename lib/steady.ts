// What a player does not say by itself (D121): how much of a song it has, and that nothing comes any more.

type Has = Pick<HTMLMediaElement, "buffered" | "currentTime" | "duration">;

/** The seconds that are loaded from where it is. */
export function aheadIn({ buffered, currentTime }: Has): number {
  for (let i = 0; i < buffered.length; i++) if (buffered.start(i) <= currentTime + 0.1 && buffered.end(i) > currentTime) return buffered.end(i) - currentTime;
  return 0;
}

/** Waits until so many seconds are loaded, or all that is left. After `most` ms it is begun with what there is, and it ends once nobody wants it. */
export async function loaded(el: Has, seconds: number, most: number, wanted: () => boolean, look = 50): Promise<void> {
  const until = Date.now() + most, enough = () => aheadIn(el) >= Math.min(seconds, (el.duration || Infinity) - el.currentTime - 0.1);
  while (wanted() && Date.now() < until && !enough()) await new Promise((r) => setTimeout(r, look));
}

/** Tells when a song stands still that is to play, while nothing of it arrives: a connection that died, when a phone changes its network, says nothing of that. */
export function stillness(limit: number) {
  let at = -1, since = 0, was = false;
  return {
    came: (now: number) => { since = now; },
    /** Whether it stands still already, for someone who presses pause because of that. */
    stuck: (now: number) => was && now - since >= 2000,
    look(place: number, going: boolean, now: number, longer = 0): boolean {
      if (!going || !was || place !== at) { at = place; since = now; was = going; return false; }
      if (now - since < limit + longer) return false;
      since = now;
      return true;
    },
  };
}
