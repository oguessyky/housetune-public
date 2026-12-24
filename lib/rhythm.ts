// Learns a song's rhythm once: where its beats and bars are, what the low, middle and high sounds do
// between them, and where one part of the song becomes another. No browser and no server parts in here.

export type Hit = { at: number; strength: number };             // seconds, 0 to 1
export type Beat = Hit & { bar: boolean };                       // bar: the first beat of one
export type Bands<T> = { low: T; mid: T; high: T };
export type Rhythm = {
  tempo: number; beats: Beat[]; hits: Bands<Hit[]>;
  levels: Bands<number[]>; step: number;                         // how loud, 0 to 1, every `step` seconds
  parts: number[];                                               // seconds at which the song changes
  width: number;                                                 // 0: both sides are the same
};
/** Raised when this file finds something else in a song than before, so songs are learned again. */
export const VERSION = 1;

const SIZE = 1024, HOP = 256, STEP = 0.125;
const EDGES = [1, 3, 5, 8, 11, 15, 20, 26, 34, 44, 57, 74, 95, 125, 165, 215, 280, 365, 512];   // in 1/1024 of the rate
const LOW = 3, MID = 12, BANDS = EDGES.length - 1;                // bands below 160 Hz, and below 2 kHz
const FLOOR = 1e-6;                                               // -60 dB: quieter is silence

class Numbers {
  private all = new Float32Array(4096);
  length = 0;
  push(v: number) {
    if (this.length === this.all.length) { const more = new Float32Array(this.length * 2); more.set(this.all); this.all = more; }
    this.all[this.length++] = v;
  }
  done() { return this.all.subarray(0, this.length); }
}

const window = Float64Array.from({ length: SIZE }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE));
const turnCos = Float64Array.from({ length: SIZE / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / SIZE));
const turnSin = Float64Array.from({ length: SIZE / 2 }, (_, i) => -Math.sin((2 * Math.PI * i) / SIZE));
const flipped = Uint16Array.from({ length: SIZE }, (_, i) => { let r = 0; for (let b = 1, v = i; b < SIZE; b <<= 1, v >>= 1) r = (r << 1) | (v & 1); return r; });

function transform(re: Float64Array, im: Float64Array) {
  for (let half = 1; half < SIZE; half <<= 1) {
    const jump = SIZE / (half * 2);
    for (let from = 0; from < SIZE; from += half * 2) for (let k = 0; k < half; k++) {
      const a = from + k, b = a + half, c = turnCos[k * jump], s = turnSin[k * jump];
      const x = re[b] * c - im[b] * s, y = re[b] * s + im[b] * c;
      re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
    }
  }
}

/** Takes a song piece by piece, so a long one needs little memory. */
export class Listener {
  private rate: number;
  private held = new Float32Array(SIZE); private holding = 0;
  private re = new Float64Array(SIZE); private im = new Float64Array(SIZE);
  private power = Array.from({ length: BANDS }, () => new Numbers());
  private notes = Array.from({ length: 12 }, () => new Numbers());
  private note: Int8Array;
  private apart = 0; private together = 0;

  constructor(rate: number) {
    this.rate = rate;
    this.note = Int8Array.from({ length: SIZE / 2 }, (_, k) => {
      const pitch = (k * rate) / SIZE;
      return pitch < 200 || pitch > 4000 ? -1 : ((Math.round(12 * Math.log2(pitch / 440)) % 12) + 12) % 12;
    });
  }

  push(left: Float32Array, right: Float32Array) {
    for (let i = 0; i < left.length; i++) {
      this.apart += (left[i] - right[i]) ** 2; this.together += (left[i] + right[i]) ** 2;
      this.held[this.holding++] = (left[i] + right[i]) / 2;
      if (this.holding === SIZE) { this.frame(); this.held.copyWithin(0, HOP); this.holding = SIZE - HOP; }
    }
  }

  private frame() {
    const { re, im } = this;
    for (let i = 0; i < SIZE; i++) { re[flipped[i]] = this.held[i] * window[i]; im[i] = 0; }
    transform(re, im);
    const notes = new Float64Array(12);
    for (let band = 0; band < BANDS; band++) {
      let sum = 0;
      for (let k = EDGES[band]; k < EDGES[band + 1]; k++) {
        const power = (re[k] * re[k] + im[k] * im[k]) * (4 / SIZE) ** 2;
        sum += power;
        if (this.note[k] >= 0) notes[this.note[k]] += Math.sqrt(power);
      }
      this.power[band].push(sum);
    }
    notes.forEach((v, n) => this.notes[n].push(v));
  }

  finish(): Rhythm {
    this.push(new Float32Array(SIZE), new Float32Array(SIZE));      // what is still held gets its frames
    const power = this.power.map((p) => p.done()), frames = power[0].length;
    const time = (frame: number) => Math.max(0, (frame * HOP + SIZE * 0.6) / this.rate);     // where in its window a hit shows most
    const loud = power.map((p) => p.map((v) => (v > FLOOR ? 1 + Math.log10(v) / 6 : 0)));    // 0 at -60 dB, 1 at the top
    const region = (from: number, to: number) => {
      const size = new Float32Array(frames), jump = new Float32Array(frames);
      for (let f = 0; f < frames; f++) {
        let sum = 0, rise = 0;
        for (let b = from; b < to; b++) { sum += power[b][f]; if (f > 1) rise += Math.max(0, loud[b][f] - loud[b][f - 2]); }
        size[f] = Math.sqrt(sum); jump[f] = rise / (to - from);
      }
      return { size, jump, swell: growth(size) };
    };
    const low = region(0, LOW), mid = region(LOW, MID), high = region(MID, BANDS);
    const onset = low.jump.map((v, f) => v + 0.7 * mid.jump[f] + 0.5 * high.jump[f]);
    const beats = findBeats(onset, this.rate / HOP);
    const force = low.swell.map((v, f) => v + 0.5 * mid.swell[f] + 0.3 * high.swell[f]);
    const forces = beats.map((f) => peak(force, f, 4)), usual = share(forces, 0.8);
    const first = firstOfBar(beats, low.swell, this.notes.map((n) => n.done()));
    const beatList = beats.map((f, i) => ({ at: time(f), strength: usual > 1e-4 ? Math.min(1, forces[i] / usual) ** 0.7 : 0, bar: i % 4 === first }));
    const levels = (size: Float32Array) => {
      const perStep = (STEP * this.rate) / HOP, out: number[] = [];
      for (let s = 0; s * perStep < frames; s++) {
        const from = Math.max(0, Math.round((s - 0.5) * perStep)), to = Math.min(frames, Math.round((s + 0.5) * perStep));
        let sum = 0;
        for (let f = from; f < to; f++) sum += size[f];
        out.push(sum / Math.max(1, to - from));
      }
      const top = share(out, 0.98);
      return out.map((v) => (top > 1e-4 ? Math.min(1, v / top) ** 0.7 : 0));
    };
    const between = beats.length > 1 ? (beats.at(-1)! - beats[0]) / (beats.length - 1) : 0;
    return {
      tempo: between ? (60 * this.rate) / HOP / between : 0, beats: beatList, step: STEP,
      hits: { low: findHits(low, time), mid: findHits(mid, time), high: findHits(high, time) },
      levels: { low: levels(low.size), mid: levels(mid.size), high: levels(high.size) },
      parts: findParts(loud, this.rate / HOP, beatList.filter((b) => b.bar).map((b) => b.at)),
      width: this.together ? Math.sqrt(this.apart / this.together) : 0,
    };
  }
}

/** The value that `part` of them stay under. */
function share(values: ArrayLike<number>, part: number): number {
  const sorted = Float32Array.from(values).sort();
  return sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * part))] : 0;
}
const peak = (values: Float32Array, at: number, reach: number) => {
  let most = 0;
  for (let f = Math.max(0, at - reach); f <= Math.min(values.length - 1, at + reach); f++) most = Math.max(most, values[f]);
  return most;
};
/** How much louder it is just after a frame than just before it. */
const growth = (size: Float32Array) => size.map((_, f) => Math.max(0, (size[f + 2] ?? 0) - (size[f - 2] ?? 0)));

function findHits({ jump, swell }: { jump: Float32Array; swell: Float32Array }, time: (f: number) => number): Hit[] {
  const REACH = 35, found: { f: number; force: number }[] = [];
  let sum = 0;
  for (let f = 0; f < Math.min(REACH, jump.length); f++) sum += jump[f];
  for (let f = 0; f < jump.length; f++) {
    if (f + REACH < jump.length) sum += jump[f + REACH];
    if (f - REACH - 1 >= 0) sum -= jump[f - REACH - 1];
    const v = jump[f], usual = sum / (Math.min(jump.length - 1, f + REACH) - Math.max(0, f - REACH) + 1);
    if (v < 0.03 || v < usual * 1.6 + 0.02) continue;
    let top = true;
    for (let g = Math.max(0, f - 5); g <= Math.min(jump.length - 1, f + 5) && top; g++) if (jump[g] > v || (jump[g] === v && g < f)) top = false;
    if (top) found.push({ f, force: peak(swell, f, 3) });
  }
  const strong = share(found.map((h) => h.force), 0.8);
  return strong < 1e-4 ? [] : found.map(({ f, force }) => ({ at: time(f), strength: Math.min(1, force / strong) ** 0.7 })).filter((h) => h.strength > 0.25);
}

/** The steady pulse that fits the onsets best, found over the whole song at once (after D. Ellis, 2007). */
function findBeats(onset: Float32Array, perSecond: number): number[] {
  const n = onset.length;
  let mean = 0, spread = 0;
  for (const v of onset) mean += v / n;
  for (const v of onset) spread += (v - mean) ** 2 / n;
  spread = Math.sqrt(spread);
  if (n < perSecond * 2 || spread < 1e-4) return [];
  const flat = onset.map((v) => (v - mean) / spread);

  const least = Math.round(0.27 * perSecond), most = Math.round(1.3 * perSecond), fits: number[] = [];
  for (let lag = 0; lag <= most + 1; lag++) {
    let sum = 0;
    if (lag >= least - 1) for (let f = lag; f < n; f++) sum += flat[f] * flat[f - lag];
    fits.push(sum * Math.exp(-0.5 * (Math.log2(Math.max(1, lag) / perSecond / 0.5) / 0.75) ** 2));
  }
  let gap = least;
  for (let lag = least; lag <= most; lag++) if (fits[lag] > fits[gap]) gap = lag;
  const [a, b, c] = [fits[gap - 1], fits[gap], fits[gap + 1]], bend = a - 2 * b + c;
  const period = gap + (bend < 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / bend)) : 0);

  const soft = flat.map((_, f) => { let s = 0; for (let d = -3; d <= 3; d++) s += (flat[f + d] ?? 0) * Math.exp(-0.5 * (d / 1.3) ** 2); return s; });
  const score = new Float64Array(n), from = new Int32Array(n).fill(-1);
  const near = Math.round(period / 2), far = Math.round(period * 2);
  const cost = Float64Array.from({ length: far + 1 }, (_, d) => (d ? 100 * Math.log(d / period) ** 2 : 0));
  for (let f = 0; f < n; f++) {
    let best = 0;                                    // 0: the pulse starts here
    for (let d = near; d <= far && d <= f; d++) { const v = score[f - d] - cost[d]; if (v > best) { best = v; from[f] = f - d; } }
    score[f] = soft[f] + best;
  }
  let last = n - 1;
  for (let f = Math.max(0, n - Math.round(period * 1.5)); f < n; f++) if (score[f] > score[last]) last = f;
  const beats: number[] = [];
  for (let f = last; f >= 0; f = from[f]) beats.push(f);
  return beats.reverse();
}

/** Of every four beats, the one where the bass and the harmony change most. */
function firstOfBar(beats: number[], bass: Float32Array, notes: Float32Array[]): number {
  if (beats.length < 8) return 0;
  const chord = beats.map((from, i) => {
    const to = beats[i + 1] ?? bass.length, sum = notes.map((n) => { let s = 0; for (let f = from; f < to; f++) s += n[f]; return s; });
    const size = Math.hypot(...sum) || 1;
    return sum.map((v) => v / size);
  });
  const change = chord.map((c, i) => (i ? 1 - c.reduce((s, v, n) => s + v * chord[i - 1][n], 0) : 0)), kick = beats.map((f) => peak(bass, f, 4));
  const even = (list: number[]) => { const m = list.reduce((s, v) => s + v, 0) / list.length; return list.map((v) => v / (m || 1)); };
  const [a, b] = [even(change), even(kick)], sums = [0, 0, 0, 0];
  beats.forEach((_, i) => { sums[i % 4] += a[i] * 0.6 + b[i]; });
  return sums.indexOf(Math.max(...sums));
}

/** Where the eight seconds after a moment sound unlike the eight before it. */
function findParts(loud: Float32Array[], perSecond: number, bars: number[]): number[] {
  const half = Math.round(perSecond / 2), count = Math.floor(loud[0].length / half), SPAN = 16, APART = 20;     // half seconds
  const sums = loud.map((band) => { const s = new Float64Array(count + 1); for (let i = 0; i < count; i++) { let v = 0; for (let f = i * half; f < (i + 1) * half; f++) v += band[f] / half; s[i + 1] = s[i] + v; } return s; });
  const unlike = Array.from({ length: count + 1 }, (_, i) => {
    const from = Math.max(0, i - SPAN), to = Math.min(count, i + SPAN);
    if (i - from < 8 || to - i < 8) return 0;
    return Math.sqrt(sums.reduce((s, b) => s + ((b[to] - b[i]) / (to - i) - (b[i] - b[from]) / (i - from)) ** 2, 0) / sums.length);
  });
  const usual = unlike.reduce((s, v) => s + v, 0) / (unlike.length || 1);
  const tops = unlike.map((v, i) => ({ v, i })).filter(({ v, i }) => v > Math.max(0.04, usual * 1.25) && unlike.slice(Math.max(0, i - APART), i + APART + 1).every((o) => o <= v));
  return tops.map(({ i }) => { const at = i / 2, bar = bars.reduce((b, v) => (Math.abs(v - at) < Math.abs(b - at) ? v : b), Infinity); return Math.abs(bar - at) < 1.2 ? bar : at; });
}

// ---- small enough to keep one for every song
const ms = (s: number) => Math.round(s * 1000), cent = (v: number) => Math.round(v * 100);
const each = <A, B>(bands: Bands<A>, f: (v: A) => B): Bands<B> => ({ low: f(bands.low), mid: f(bands.mid), high: f(bands.high) });

export function pack(r: Rhythm): string {
  return JSON.stringify({ tempo: Math.round(r.tempo * 100) / 100, step: r.step, width: Math.round(r.width * 1000) / 1000, parts: r.parts.map(ms),
    beats: r.beats.map((b) => [ms(b.at), cent(b.strength), b.bar ? 1 : 0]),
    hits: each(r.hits, (list) => list.map((h) => [ms(h.at), cent(h.strength)])),
    levels: each(r.levels, (list) => btoa(list.map((v) => String.fromCharCode(Math.round(v * 255))).join(""))) });
}

export function unpack(text: string): Rhythm {
  const r = JSON.parse(text) as { tempo: number; step: number; width: number; parts: number[]; beats: number[][]; hits: Bands<number[][]>; levels: Bands<string> };
  return { tempo: r.tempo, step: r.step, width: r.width, parts: r.parts.map((v) => v / 1000),
    beats: r.beats.map(([at, strength, bar]) => ({ at: at / 1000, strength: strength / 100, bar: bar === 1 })),
    hits: each(r.hits, (list) => list.map(([at, strength]) => ({ at: at / 1000, strength: strength / 100 }))),
    levels: each(r.levels, (list) => [...atob(list)].map((c) => c.charCodeAt(0) / 255)) };
}
