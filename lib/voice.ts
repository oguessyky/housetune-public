// What a singer alone tells (D52, D53): where there is singing. Everything here takes one side of sound.

const STEP = 0.02;                         // seconds
const GAP = 0.32, SHORTEST = 0.18;        // a breath does not end a phrase, and a click is not one

/** How loud it is, every 20 thousandths of a second, in dB. */
export function loudness(sound: Int16Array, rate: number): Float32Array {
  const size = Math.round(rate * STEP), out = new Float32Array(Math.floor(sound.length / size));
  for (let f = 0; f < out.length; f++) {
    let sum = 0;
    for (let i = f * size; i < (f + 1) * size; i++) sum += (sound[i] / 32768) ** 2;
    out[f] = 10 * Math.log10(sum / size + 1e-10);
  }
  return out;
}

/** From when to when someone sings, phrase by phrase. */
export function sungIn(sound: Int16Array, rate: number): [number, number][] {
  const loud = loudness(sound, rate), sorted = Float32Array.from(loud).sort();
  if (!sorted.length) return [];
  const top = sorted[Math.floor(sorted.length * 0.95)], floor = sorted[Math.floor(sorted.length * 0.05)];
  const enough = Math.max(-46, top - 26, Math.min(floor + 10, top - 12)), found: [number, number][] = [];
  if (top < -46) return [];
  for (let f = 0; f < loud.length; f++) {
    if (loud[f] < enough) continue;
    const last = found.at(-1), at = f * STEP;
    if (last && at - last[1] <= GAP) last[1] = at + STEP; else found.push([at, at + STEP]);
  }
  return found.filter(([a, b]) => b - a >= SHORTEST);
}
