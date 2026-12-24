// Following the place in the song (D123). Every screen has its own number of pictures a second, some phones 120, and none of
// what follows the song needs that many. While the song rests there is nothing to follow.

export type Clock = { now: () => number; /** Both give back what calls it off. */ later: (run: () => void, ms: number) => () => void; /** With the next picture; a page that is not seen has none. */ show: (run: () => void) => () => void };
const PAGE: Clock = {
  now: () => performance.now(),
  later: (run, ms) => { const id = setTimeout(run, ms); return () => clearTimeout(id); },
  show: (run) => { const id = requestAnimationFrame(run); return () => cancelAnimationFrame(id); },
};
/** Seconds the place has to move to have moved: what the sound card says of its delay is never quite the same. */
const MOVED = 0.02;
const RESTS = 500, LOOK = 240, EARLY = 6, NEAR = 3;      // ms: after so long it rests; how often it is looked at then; a picture is asked for a little before it is due, and one that comes nearly then will do

/** Calls `draw` with the place in the song at once, then about every `every` ms while it moves. Gives back what ends it. */
export function follow(heard: () => number, draw: (time: number) => void, every: number, clock: Clock = PAGE): () => void {
  let off = () => {}, last = NaN, moved = clock.now(), over = false;
  const look = () => {
    if (over) return;
    const time = heard(), now = clock.now();
    if (!(Math.abs(time - last) < MOVED)) { last = time; moved = now; }
    draw(time);
    const due = () => { if (clock.now() - now < every - NEAR) off = clock.show(due); else look(); };      // a fast screen has a picture too soon
    if (!over) off = clock.later(() => { off = clock.show(due); }, now - moved > RESTS ? LOOK : Math.max(0, every - EARLY));
  };
  look();
  return () => { over = true; off(); };
}
