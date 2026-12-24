// A small network that learns where a line starts in the sound of its singer (D54). It is taught by lines whose times
// people wrote for the very same recording, and by what a listener moved by hand. It is only used when it finds the
// starts better than the fixed rule does, in songs it was not taught with.

const FRAME = 0.01, BEFORE = 70, AFTER = 110, FRAMES = BEFORE + AFTER, FROM = 25, TO = FRAMES - 30, EDGE = 8;
const INPUTS = 12, HIDDEN = 10, SIZE = HIDDEN * (INPUTS + 1) + HIDDEN, VERSION = 1;
/** `start`: where the line really starts, in seconds from the middle of its window. */
export type Taught = { song: string; window: Uint8Array; start: number; weight: number };

/** The sound around a time, as how loud it is and how sharp, in hundredths of a second. */
export function windowAt(sound: Int16Array, rate: number, time: number): Uint8Array {
  const size = Math.round(rate * FRAME), out = new Uint8Array(FRAMES * 2), first = Math.round(time / FRAME) - BEFORE, byte = (sum: number) => Math.max(0, Math.min(255, Math.round((10 * Math.log10(sum / size + 1e-9) + 90) * 2.8)));
  for (let f = 0; f < FRAMES; f++) {
    const at = (first + f) * size;
    let loud = 0, sharp = 0;
    if (at >= 1 && at + size <= sound.length) for (let i = at; i < at + size; i++) { loud += (sound[i] / 32768) ** 2; sharp += ((sound[i] - sound[i - 1]) / 32768) ** 2; }
    out[f] = byte(loud); out[FRAMES + f] = byte(sharp);
  }
  return out;
}
export const inWindow = (window: Uint8Array) => window.length === FRAMES * 2;
const smooth = (v: Uint8Array) => Float32Array.from(v, (_, f) => { let s = 0, n = 0; for (let g = Math.max(0, f - 2); g <= Math.min(v.length - 1, f + 2); g++, n++) s += v[g]; return s / n / 28; });      // in tens of dB

/** The fixed rule: where the voice rises most, close by; 0 when it does not. */
export function riseIn(window: Uint8Array, back = 20, on = 55, least = 0.7): number {
  const loud = smooth(window.subarray(0, FRAMES));
  let best = least, at = 0;
  for (let f = BEFORE - back; f <= BEFORE + on; f++) { const rise = loud[f + 4] - loud[f - 4]; if (rise > best) { best = rise; at = f - BEFORE; } }
  return at * FRAME;
}

/** What the network is told about each place where the line could start. */
function look(window: Uint8Array): Float32Array {
  const loud = smooth(window.subarray(0, FRAMES)), sharp = smooth(window.subarray(FRAMES)), top = Math.max(...loud), edge = Math.max(...sharp), out = new Float32Array((TO - FROM) * INPUTS);
  const sums = [loud, sharp].map((v) => { const s = new Float32Array(FRAMES + 1); v.forEach((x, i) => { s[i + 1] = s[i] + x; }); return s; }), mean = (n: number, a: number, b: number) => (sums[n][b] - sums[n][a]) / (b - a);
  for (let f = FROM; f < TO; f++) {
    const off = (f - BEFORE) / 50;
    out.set([loud[f + 4] - loud[f - 4], loud[f + EDGE] - loud[f - EDGE], loud[f] - top + 1.5, mean(0, f, f + 12) - top + 1, mean(0, f + 12, f + 30) - top + 1, mean(0, f - 20, f) - top + 2,
      sharp[f + 4] - sharp[f - 4], mean(1, f, f + 12) - edge + 1, mean(1, f, f + 15) - mean(0, f, f + 15) + 1, mean(1, f - 15, f) - mean(0, f - 15, f) + 1, off, off * off], (f - FROM) * INPUTS);
  }
  return out;
}

export class LineNet {
  readonly w: Float64Array;
  constructor(w: Float64Array) { this.w = w; }
  toJSON() { return { v: VERSION, w: [...this.w].map((x) => Math.round(x * 1e6) / 1e6) }; }
  static read(kept: unknown): LineNet | null {
    const { v, w } = (kept ?? {}) as { v?: unknown; w?: unknown };
    return v === VERSION && Array.isArray(w) && w.length === SIZE && w.every(Number.isFinite) ? new LineNet(Float64Array.from(w as number[]).map((x) => Math.round(x * 1e6) / 1e6)) : null;
  }

  /** How likely the line starts at each place; `mids` is filled for learning. */
  likely(seen: Float32Array, mids?: Float64Array): Float64Array {
    const { w } = this, n = seen.length / INPUTS, out = new Float64Array(n);
    let most = -Infinity;
    for (let c = 0; c < n; c++) {
      let sum = 0;
      for (let h = 0; h < HIDDEN; h++) {
        const at = h * (INPUTS + 1);
        let v = w[at + INPUTS];
        for (let i = 0; i < INPUTS; i++) v += w[at + i] * seen[c * INPUTS + i];
        const mid = Math.tanh(v);
        if (mids) mids[c * HIDDEN + h] = mid;
        sum += mid * w[HIDDEN * (INPUTS + 1) + h];
      }
      out[c] = sum; most = Math.max(most, sum);
    }
    let all = 0;
    for (let c = 0; c < n; c++) all += out[c] = Math.exp(out[c] - most);
    for (let c = 0; c < n; c++) out[c] /= all;
    return out;
  }
  /** Where the line starts, in seconds from the middle: the middle of the likeliest tenth of a second. */
  startIn(window: Uint8Array): number {
    const p = this.likely(look(window));
    let best = 0, at = 0;
    for (let c = 0; c < p.length; c++) { let sum = 0; for (let k = Math.max(0, c - 4); k <= Math.min(p.length - 1, c + 4); k++) sum += p[k]; if (sum > best) { best = sum; at = c; } }
    let sum = 0, mean = 0;
    for (let k = Math.max(0, at - 4); k <= Math.min(p.length - 1, at + 4); k++) { sum += p[k]; mean += p[k] * k; }
    return (mean / sum + FROM - BEFORE) * FRAME;
  }
}

const breathe = () => new Promise<void>((r) => setImmediate(r));      // songs are played while it learns
type Seen = Taught & { seen: Float32Array; want: Float64Array };

/** Goes over the lessons again and again, and turns every weight a little towards the right answer each time. */
async function teach(lessons: Seen[], rounds = 50): Promise<LineNet> {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647, w = Float64Array.from({ length: SIZE }, () => (random() - 0.5) * 0.6), net = new LineNet(w);
  const first = new Float64Array(SIZE), second = new Float64Array(SIZE), mids = new Float64Array((TO - FROM) * HIDDEN), last = HIDDEN * (INPUTS + 1), order = lessons.map((_, i) => i);
  let turn = 0, since = performance.now();
  for (let round = 0; round < rounds; round++) {
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    const speed = 0.02 * (1 - (0.85 * round) / rounds);
    for (let b = 0; b < order.length; b += 16) {
      const turnBy = new Float64Array(SIZE), some = order.slice(b, b + 16);
      for (const n of some) {
        const { seen, want, weight } = lessons[n], p = net.likely(seen, mids);
        for (let c = 0; c < p.length; c++) {
          const off = ((p[c] - want[c]) * weight) / some.length;
          if (Math.abs(off) < 1e-7) continue;
          for (let h = 0; h < HIDDEN; h++) {
            const mid = mids[c * HIDDEN + h], into = off * w[last + h] * (1 - mid * mid), at = h * (INPUTS + 1);
            turnBy[last + h] += off * mid;
            for (let i = 0; i < INPUTS; i++) turnBy[at + i] += into * seen[c * INPUTS + i];
            turnBy[at + INPUTS] += into;
          }
        }
      }
      turn++;
      for (let i = 0; i < SIZE; i++) {
        const by = turnBy[i] + 0.0006 * w[i];
        first[i] = 0.9 * first[i] + 0.1 * by; second[i] = 0.999 * second[i] + 0.001 * by * by;
        w[i] -= (speed * (first[i] / (1 - 0.9 ** turn))) / (Math.sqrt(second[i] / (1 - 0.999 ** turn)) + 1e-8);
      }
      if (performance.now() - since > 25) { await breathe(); since = performance.now(); }
    }
  }
  return LineNet.read(net.toJSON())!;
}

export const LEAST_LINES = 60, LEAST_SONGS = 5;
/** `before` and `after`: how far off the starts are, in the middle, by the fixed rule and as learned, in songs it did not know. */
export type Learned = { net: LineNet | null; before: number; after: number; lines: number; songs: number };

/** Learns from the lessons, after it was tested: each fifth of the songs is found by what the others taught. */
export async function learnFrom(lessons: Taught[], anyway = false): Promise<Learned> {
  const all: Seen[] = lessons.filter((l) => inWindow(l.window) && Math.abs(l.start) < 0.65).map((l) => {
    const want = Float64Array.from({ length: TO - FROM }, (_, c) => Math.exp(-0.5 * (((c + FROM - BEFORE) * FRAME - l.start) / 0.03) ** 2)), sum = want.reduce((s, v) => s + v, 0) || 1;
    return { ...l, seen: look(l.window), want: want.map((v) => v / sum) };
  });
  const songs = [...new Set(all.map((l) => l.song))], result = { net: null, before: 0, after: 0, lines: all.length, songs: songs.length };
  if (all.length < LEAST_LINES || songs.length < LEAST_SONGS) return result;
  const off: [number, number, number][] = [], parts = Math.min(5, songs.length);
  for (let part = 0; part < parts; part++) {
    const hidden = new Set(songs.filter((_, i) => i % parts === part)), net = await teach(all.filter((l) => !hidden.has(l.song)));
    for (const l of all) if (hidden.has(l.song)) off.push([Math.abs(riseIn(l.window) - l.start), Math.abs(net.startIn(l.window) - l.start), l.weight]);
  }
  const middle = (n: 0 | 1) => { const s = [...off].sort((a, b) => a[n] - b[n]), half = s.reduce((sum, o) => sum + o[2], 0) / 2; let sum = 0; return s.find((o) => (sum += o[2]) >= half)![n]; };
  const far = (n: 0 | 1) => off.reduce((s, o) => s + (o[n] > 0.3 ? o[2] : 0), 0), before = middle(0), after = middle(1);
  const better = after < before * 0.95 && far(1) <= far(0) * 1.05;
  return { ...result, before, after, net: better || anyway ? await teach(all) : null };
}
