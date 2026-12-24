const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** A song and the place in it, in milliseconds, as this browser remembers them between visits. */
export const placeText = (song: string, at: number) => `?song=${song}&t=${Math.max(0, Math.round(at * 1000))}`;

/** Reads that again, and an address from the time when it was kept there. */
export function placeOf(search: string): { song: string; at: number } | null {
  const asked = new URLSearchParams(search), song = asked.get("song") ?? "", t = asked.get("t") ?? "";
  return ID.test(song) ? { song, at: /^\d{1,9}$/.test(t) ? Number(t) / 1000 : 0 } : null;
}
