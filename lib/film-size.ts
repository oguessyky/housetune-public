/** The most lines a video is played with, unless the admin lets larger ones through (D159). */
export const CAP = 720;
const KNOWN = [144, 240, 360, 480, 720, 1080, 1440, 2160, 4320];
type Side = number | null | undefined;

/** How many lines a video would have with a whole screen around it, however it is held or cut. */
const linesOf = (w: number, h: number) => { const [long, short] = [Math.max(w, h), Math.min(w, h)], lines = Math.max(short, Math.round((long * 9) / 16)); return KNOWN.find((k) => Math.abs(k - lines) <= k * 0.08) ?? lines; };
/** What people call it: 720p, 1080p. Null when nobody knows. */
export const sizeOf = (w: Side, h: Side): string | null => (w && h ? `${linesOf(w, h)}p` : null);
export const tooLarge = (w: Side, h: Side): boolean => !!w && !!h && linesOf(w, h) > CAP;
/** How wide and high its smaller copy is: the same shape, and an even number each way. */
export function smaller(w: number, h: number): [number, number] {
  const by = CAP / Math.max(Math.min(w, h), (Math.max(w, h) * 9) / 16), even = (n: number) => 2 * Math.round((n * by) / 2);
  return [even(w), even(h)];
}
