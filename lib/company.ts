// Karaoke plays a song's parts beside it: the music without the singer, and the singer alone. The song itself keeps
// the time, unheard, so the lyrics, the video and the bar go on as they are and nothing has to load again.

const NEAR = 0.015, FAR = 0.15, MOST = 0.03;          // seconds, seconds, and of the speed

/** What a part must do to be where the song is: go there, or be a little faster or slower, which nobody hears. */
export function nudge(song: number, part: number): { rate: number; to?: number } {
  const off = part - song;
  if (Math.abs(off) > FAR) return { to: song, rate: 1 };
  return { rate: Math.abs(off) <= NEAR ? 1 : 1 - Math.max(-MOST, Math.min(MOST, off * 0.6)) };
}

export type Mix = { whole: number; shared: number; band: number; voice: number };
/** How loud each way of playing a song is. `shared`: the song less what both its sides share, the quick way (D36). */
export function mixOf({ sung, karaoke, parts, shared }: { sung: number; karaoke: boolean; parts: boolean; shared: boolean }): Mix {
  if (karaoke && parts) return { whole: 0, shared: 0, band: 1, voice: sung };
  if (karaoke && shared) return { whole: sung, shared: 1 - sung, band: 0, voice: 0 };
  return { whole: 1, shared: 0, band: 0, voice: 0 };
}
