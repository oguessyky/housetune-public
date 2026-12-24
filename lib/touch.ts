/** Where a wheel turned over a slider from 0 to 1 takes it: a notch is a twentieth, and a touchpad moves it finely. */
export function wheelTo(from: number, turned: number, mode: number): number {
  const notches = Math.max(-2, Math.min(2, turned / (mode === 0 ? 100 : 3)));
  return Math.round(Math.max(0, Math.min(1, from - notches * 0.05)) * 1000) / 1000;
}

/** The way a finger went, when it clearly went one way and did not stop to think. */
export function swipeOf(x: number, y: number, ms: number): "left" | "right" | "up" | "down" | null {
  const far = Math.max(Math.abs(x), Math.abs(y)), aside = Math.min(Math.abs(x), Math.abs(y));
  if (far < 45 || aside > far * 0.6 || ms > 800) return null;
  return Math.abs(x) > Math.abs(y) ? (x < 0 ? "left" : "right") : y < 0 ? "up" : "down";
}
