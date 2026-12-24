export type Colour = [number, number, number];

/** Up to four strong colours from a small picture of the cover; null when it has none. */
export function paletteOf(pixels: Uint8ClampedArray): Colour[] | null {
  const bins = Array.from({ length: 24 }, () => ({ weight: 0, r: 0, g: 0, b: 0 }));
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const [r, g, b, a] = pixels.subarray(i, i + 4);
    const max = Math.max(r, g, b), chroma = max - Math.min(r, g, b);
    if (a < 128 || chroma < 28 || max < 40) continue;
    const bin = bins[Math.floor(hueOf(r, g, b) / 15) % 24];
    const weight = (chroma / 255) ** 1.5;
    bin.weight += weight; bin.r += r * weight; bin.g += g * weight; bin.b += b * weight;
  }
  const strongest = bins.map((bin, hue) => ({ ...bin, hue })).filter((b) => b.weight > 0)
    .sort((a, b) => b.weight - a.weight);
  if (!strongest.length || strongest[0].weight * 4 < pixels.length * 0.002) return null;

  const chosen: typeof strongest = [];
  for (const bin of strongest) {
    const apart = chosen.every((c) => Math.min(Math.abs(c.hue - bin.hue), 24 - Math.abs(c.hue - bin.hue)) >= 2);
    if (apart && bin.weight >= strongest[0].weight * 0.04) chosen.push(bin);
    if (chosen.length === 4) break;
  }
  return chosen.map((c): Colour => [c.r / c.weight, c.g / c.weight, c.b / c.weight]);
}

/** Only for sorting the cover's colours into bins; the page's own hues are oklch (lib/theme.ts). */
function hueOf(r: number, g: number, b: number): number {
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  if (!d) return 0;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}
