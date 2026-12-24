import type { Colour } from "./palette.ts";
import type { Part } from "./singing.ts";
import { hueOf } from "./theme.ts";

export type Picture = { data: Uint8ClampedArray; width: number; height: number };

/** Where a line can stand, as parts of the picture. The middle is left to whoever is in it. */
export const SPOTS = [
  { name: "low left", x: 0.05, y: 0.6, w: 0.42, h: 0.3 },
  { name: "low right", x: 0.53, y: 0.6, w: 0.42, h: 0.3 },
  { name: "high right", x: 0.53, y: 0.14, w: 0.42, h: 0.3 },
  { name: "high left", x: 0.05, y: 0.16, w: 0.42, h: 0.3 },
] as const;

const STAY = 14;      // how much calmer another place must be, of 255, before a line moves there

function* inside({ width, height, data }: Picture, spot: number) {
  const { x, y, w, h } = SPOTS[spot];
  for (let row = Math.round(y * height); row < Math.round((y + h) * height); row++)
    for (let col = Math.ceil(x * width); col < Math.floor((x + w) * width); col++) {
      const i = (row * width + col) * 4;
      yield [data[i], data[i + 1], data[i + 2]] as Colour;
    }
}

/** How much happens in a place: how far its parts are from their middle, and a little for bright ones, that need more shade. */
function busy(picture: Picture, spot: number): number {
  const lights = [...inside(picture, spot)].map(([r, g, b]) => 0.299 * r + 0.587 * g + 0.114 * b);
  const middle = lights.reduce((s, v) => s + v, 0) / (lights.length || 1);
  return Math.sqrt(lights.reduce((s, v) => s + (v - middle) ** 2, 0) / (lights.length || 1)) + middle * 0.12;
}

/** The calmest place for a line, or the one it has now while that is nearly as good. */
export function quietSpot(picture: Picture, now: number | null): number {
  const all = SPOTS.map((_, i) => busy(picture, i)), best = all.indexOf(Math.min(...all));
  return now !== null && all[now] - all[best] < STAY ? now : best;
}

/** The hue of the light in a place; null when it has no colour to speak of. */
export function lightOf(picture: Picture, spot: number): number | null {
  const sum = [0, 0, 0];
  let n = 0;
  for (const colour of inside(picture, spot)) { colour.forEach((v, i) => { sum[i] += v; }); n++; }
  const mean = sum.map((v) => v / (n || 1)) as Colour;
  return Math.max(...mean) - Math.min(...mean) < 12 ? null : hueOf(mean);
}

/** The word a line rests on, when one is clearly held longer than the others; -1 when none is. */
export function heldWord(parts: Part[]): number {
  if (parts.length < 3) return -1;
  const long = parts.map((p) => p.to - p.from), usual = [...long].sort((a, b) => a - b)[long.length >> 1], most = Math.max(...long);
  return most >= 0.55 && most > usual * 1.6 ? long.indexOf(most) : -1;
}
