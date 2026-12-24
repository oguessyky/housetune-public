import type { Colour } from "./palette.ts";
import type { Part } from "./singing.ts";
import { hueOf } from "./theme.ts";

// How the lines of Scene are set into a picture (D47, D118). A video is studied once, by the server: for each half second
// and each of 16 by 9 places how light it is, in what colour, and how much is in it. A line then knows all the time it will
// stand there what is behind it.

export type Picture = { data: ArrayLike<number>; width: number; height: number };
type Spot = { name: string; x: number; y: number; w: number; h: number; /** how much calmer it has to be than the others */ less?: number };

/** Where a line can stand, as parts of the picture. The middle is left to whoever is in it. */
export const SPOTS: readonly Spot[] = [
  { name: "low left", x: 0.05, y: 0.6, w: 0.42, h: 0.3 },
  { name: "low right", x: 0.53, y: 0.6, w: 0.42, h: 0.3 },
  { name: "high right", x: 0.53, y: 0.14, w: 0.42, h: 0.3 },
  { name: "high left", x: 0.05, y: 0.16, w: 0.42, h: 0.3 },
  { name: "left", x: 0.05, y: 0.37, w: 0.32, h: 0.3, less: 6 },
  { name: "right", x: 0.63, y: 0.37, w: 0.32, h: 0.3, less: 6 },
];
/** On a phone a line has all of the width. */
export const WIDE_SPOTS: readonly Spot[] = [{ name: "low", x: 0.05, y: 0.5, w: 0.9, h: 0.29 }, { name: "high", x: 0.05, y: 0.16, w: 0.9, h: 0.3 }];

export const STUDY = 1;       // another number when what is studied changes: every video is studied again then
const COLS = 16, ROWS = 9, PER = 5, SIZE = COLS * ROWS * PER, HEAD = 6;
/** `shape`: how wide the picture is for its height. `cells`: red, green, blue, and how dark and how light it gets, for each place of each picture. */
export type Study = { cells: Uint8Array; frames: number; rate: number; shape: number };
/** What the pictures are made to before they are looked at. */
export const LOOK = { width: COLS * 8, height: ROWS * 8 };

const lightness = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;

const line = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const LINE = Float32Array.from({ length: 256 }, (_, v) => line(v)), GREY = Uint8Array.from({ length: 4097 }, (_, i) => { const y = i / 4096; return Math.round(255 * (y <= 0.0031308 ? y * 12.92 : 1.055 * y ** (1 / 2.4) - 0.055)); });
/** The grey that is as bright to the eye as a colour: what counts for reading. */
const greyOf = (r: number, g: number, b: number) => GREY[Math.round((0.2126 * LINE[r | 0] + 0.7152 * LINE[g | 0] + 0.0722 * LINE[b | 0]) * 4096)];

/** One picture, looked at. `soft` is for one that is shown blurred, where only the middle of each place is left. */
export function cellsOf({ data, width, height }: Picture, soft = false): Uint8Array {
  const out = new Uint8Array(SIZE), per = data.length / (width * height), wide = width / COLS, high = height / ROWS, lights = new Float32Array(wide * high);
  for (let row = 0, o = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++, o += PER) {
    let r = 0, g = 0, b = 0, n = 0;
    for (let y = row * high; y < (row + 1) * high; y++) for (let x = col * wide; x < (col + 1) * wide; x++) {
      const i = (y * width + x) * per;
      r += data[i]; g += data[i + 1]; b += data[i + 2]; lights[n++] = greyOf(data[i], data[i + 1], data[i + 2]);
    }
    lights.sort();
    const middle = greyOf(r / n, g / n, b / n);
    out.set([r / n, g / n, b / n, soft ? middle : lights[Math.floor(n * 0.06)], soft ? middle : lights[Math.ceil(n * 0.94) - 1]], o);
  }
  return out;
}

export function studyOf(pictures: Picture[], shape: number, rate: number, soft = false): Study {
  const cells = new Uint8Array(pictures.length * SIZE);
  pictures.forEach((p, i) => cells.set(cellsOf(p, soft), i * SIZE));
  return { cells, frames: pictures.length, rate, shape };
}

export function pack({ cells, rate, shape }: Study): Uint8Array {
  const out = new Uint8Array(HEAD + cells.length);
  new DataView(out.buffer).setUint16(2, Math.round(shape * 1000));
  out[0] = STUDY; out[1] = rate; out.set(cells, HEAD);
  return out;
}
export function unpack(kept: Uint8Array): Study | null {
  if (kept.length < HEAD + SIZE || kept[0] !== STUDY) return null;
  const shape = new DataView(kept.buffer, kept.byteOffset).getUint16(2) / 1000;
  return { cells: kept.subarray(HEAD), frames: Math.floor((kept.length - HEAD) / SIZE), rate: kept[1], shape };
}

// ---- can it be read? ----
const LIGHT = { ink: 0.9, ground: 14 }, DARK = { ink: 0.014, ground: 240 };       // the words of globals.css, as brightness, and what is behind their letters, as a grey
export const AIM = 5.5;       // more than the 4.5 that is needed: a video has more in it than what was looked at
/** The contrast of the words with a grey behind them, when `shade` of what helps them is laid over it. */
export function readable(grey: number, light: boolean, shade: number): number {
  const { ink, ground } = light ? LIGHT : DARK, behind = line(grey + (ground - grey) * shade);
  return (Math.max(ink, behind) + 0.05) / (Math.min(ink, behind) + 0.05);
}
/** As little as makes the words readable there. */
function shadeFor(grey: number, light: boolean): number {
  if (readable(grey, light, 0) >= AIM || (light ? grey <= LIGHT.ground : grey >= DARK.ground)) return 0;
  let none = 0, all = 1;
  for (let i = 0; i < 12; i++) { const half = (none + all) / 2; if (readable(grey, light, half) >= AIM) all = half; else none = half; }
  return all;
}
/** How strong each of the three layers around the letters is (.under-it in globals.css), to be `shade` together. Right beside a letter they cover this much of what is under them. */
const COVER = [0.5, 0.36, 0.3];
export function strengthOf(shade: number): number {
  let none = 0, all = 1;
  for (let i = 0; i < 12; i++) { const half = (none + all) / 2; if (1 - COVER.reduce((left, c) => left * (1 - c * half), 1) >= shade) all = half; else none = half; }
  return shade ? all : 0;
}
/** What is enough over any picture, for when nobody knows what comes. */
export const ANY = shadeFor(255, true);

// ---- where, and how? ----
export type Plan = { spot: number; light: boolean; shade: number; hue: number | null; at: number };
export type View = { /** how wide the stage is for its height */ shape: number; narrow: boolean };
const STAY = 14, CUT = 34;      // how much calmer another place must be before a line moves there; and from where on it is another picture

/** The places of the study that lie behind a spot, when the picture fills the stage and what does not fit is cut off. */
function behind(spot: Spot, study: Study, view: View): number[] {
  const w = Math.min(1, view.shape / study.shape), h = Math.min(1, study.shape / view.shape), found: number[] = [];
  const cols = [((1 - w) / 2 + spot.x * w) * COLS, ((1 - w) / 2 + (spot.x + spot.w) * w) * COLS], rows = [((1 - h) / 2 + spot.y * h) * ROWS, ((1 - h) / 2 + (spot.y + spot.h) * h) * ROWS];
  // one that lies half in it counts
  for (let y = Math.round(rows[0]); y < Math.max(Math.round(rows[0]) + 1, Math.round(rows[1])); y++)
    for (let x = Math.round(cols[0]); x < Math.max(Math.round(cols[0]) + 1, Math.round(cols[1])); x++) found.push((Math.min(y, ROWS - 1) * COLS + Math.min(x, COLS - 1)) * PER);
  return found;
}
/** How different two pictures are, on the whole. */
function apart({ cells }: Study, a: number, b: number): number {
  let sum = 0;
  for (let i = 0; i < SIZE; i += PER) sum += Math.abs(lightness(cells[a + i], cells[a + i + 1], cells[a + i + 2]) - lightness(cells[b + i], cells[b + i + 1], cells[b + i + 2]));
  return sum / (COLS * ROWS);
}
const at = (sorted: number[], part: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * part))];

/** Where a line stands from `from` to `until`, and how it looks there. */
export function planLine(study: Study, from: number, until: number, view: View, last: Pick<Plan, "spot" | "light" | "at"> | null): Plan {
  const { cells, frames, rate } = study, frame = (time: number) => Math.max(0, Math.min(frames - 1, Math.floor(time * rate)));
  const first = frame(from), end = Math.max(first, frame(until)), spots = view.narrow ? WIDE_SPOTS : SPOTS;
  const cut = !last || apart(study, frame(last.at) * SIZE, first * SIZE) > CUT;      // in another picture a line is free to go elsewhere
  const steady = new Set<number>();
  for (let f = first + 1; f <= end; f++) if (apart(study, (f - 1) * SIZE, f * SIZE) < CUT) steady.add(f);
  const all = spots.map((spot, i) => {
    const places = behind(spot, study, view), dark: number[] = [], bright: number[] = [], mean = [0, 0, 0];
    let full = 0, moves = 0, spread = 0;
    for (let f = first; f <= end; f++) {
      let sum = 0, squares = 0;
      for (const p of places) {
        const o = f * SIZE + p, now = lightness(cells[o], cells[o + 1], cells[o + 2]);
        for (let c = 0; c < 3; c++) mean[c] += cells[o + c];
        dark.push(cells[o + 3]); bright.push(cells[o + 4]); full += cells[o + 4] - cells[o + 3]; sum += now; squares += now * now;
        if (steady.has(f)) moves += Math.abs(now - lightness(cells[o - SIZE], cells[o - SIZE + 1], cells[o - SIZE + 2]));
      }
      spread += Math.sqrt(Math.max(0, squares / places.length - (sum / places.length) ** 2));
    }
    const n = places.length * (end - first + 1);
    dark.sort((a, b) => a - b); bright.sort((a, b) => a - b);
    const onDark = shadeFor(at(bright, 0.96), true), onBright = shadeFor(at(dark, 0.04), false), lean = cut ? 0.05 : last!.light ? 0.2 : -0.2;
    const light = onDark <= onBright + lean, shade = light ? onDark : onBright, colour = mean.map((v) => v / n) as Colour;
    const hue = Math.max(...colour) - Math.min(...colour) < 12 ? null : hueOf(colour);
    return { spot: i, light, shade, hue, at: from, busy: full / n + spread / (end - first + 1) + 2 * moves / Math.max(1, steady.size * places.length) + shade * 40 + (spot.less ?? 0) };
  });
  const best = all.reduce((a, b) => (b.busy < a.busy ? b : a)), now = last && all[last.spot], { busy: _, ...plan } = now && now.busy - best.busy < (cut ? STAY / 4 : STAY) ? now : best;
  return plan;
}

/** The word a line rests on, when one is clearly held longer than the others; -1 when none is. */
export function heldWord(parts: Part[]): number {
  if (parts.length < 3) return -1;
  const long = parts.map((p) => p.to - p.from), usual = [...long].sort((a, b) => a - b)[long.length >> 1], most = Math.max(...long);
  return most >= 0.55 && most > usual * 1.6 ? long.indexOf(most) : -1;
}
