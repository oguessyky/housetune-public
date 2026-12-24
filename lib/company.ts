// Karaoke plays a song's parts beside it: the music without the singer, and the singer alone. The song itself keeps
// the time, unheard, so the lyrics, the video and the bar go on as they are and nothing has to load again.

export type Mix = { whole: number; shared: number; band: number; voice: number };
/** How loud each way of playing a song is. `shared`: the song less what both its sides share, the quick way (D36). */
export function mixOf({ sung, karaoke, parts, shared }: { sung: number; karaoke: boolean; parts: boolean; shared: boolean }): Mix {
  if (karaoke && parts) return { whole: 0, shared: 0, band: 1, voice: sung };
  if (karaoke && shared) return { whole: sung, shared: 1 - sung, band: 0, voice: 0 };
  return { whole: 1, shared: 0, band: 0, voice: 0 };
}
