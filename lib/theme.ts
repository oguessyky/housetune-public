import type { Colour } from "./palette.ts";

export type ThemeName = "light" | "dark";
export type Hues = [number, number, number];
type Rgb = [number, number, number];      // 0 to 1, as a screen takes it
type Shade = [lightness: number, chroma: number];

/** The parts of each theme the fluid shares with the page; app/globals.css has the same numbers. */
export type Shades = { floor: Shade; ink: Shade; pools: [Shade, Shade, Shade]; waiting: number };
export const THEMES: Record<ThemeName, Shades> = {
  light: { floor: [0.965, 0.012], ink: [0.2, 0.045], pools: [[0.83, 0.085], [0.88, 0.065], [0.8, 0.08]], waiting: 0.52 },
  dark: { floor: [0.17, 0.025], ink: [0.985, 0.006], pools: [[0.4, 0.09], [0.34, 0.08], [0.43, 0.075]], waiting: 0.48 },
};
/** Neon is not the others made stronger: a wall that is nearly black, and light as strong as a screen has. app/neon.css has the same numbers. */
const NEON: Shades = { floor: [0.115, 0.03], ink: [0.985, 0.012], pools: [[0.38, 0.2], [0.33, 0.18], [0.39, 0.2]], waiting: 0.48 };
/** Pastel is paper in the morning: light, and sweeter than the others made weaker would be. app/pastel.css has the same numbers. */
const PASTEL: Shades = { floor: [0.972, 0.016], ink: [0.27, 0.05], pools: [[0.885, 0.068], [0.915, 0.055], [0.87, 0.062]], waiting: 0.55 };
/** Starlight is a night sky with no town near it. app/starlight.css has the same numbers. */
const STARLIGHT: Shades = { floor: [0.16, 0.045], ink: [0.985, 0.012], pools: [[0.37, 0.11], [0.3, 0.09], [0.4, 0.1]], waiting: 0.48 };
/** Galaxy is black with clouds of light in it. app/galaxy.css has the same numbers. */
const GALAXY: Shades = { floor: [0.12, 0.035], ink: [0.985, 0.012], pools: [[0.38, 0.17], [0.32, 0.14], [0.39, 0.16]], waiting: 0.48 };
/** How much of a pool's colour covers the floor where it is thickest. */
export const MOST_INK = 0.9;
/** How much of the dark floor lies over a video, so that lyrics can be read on a white one. */
export const VEIL = 0.72;
/** The same for the fluid, behind the lyrics only: it is left bright where no words are. */
export const SHADE = 0.45;

const radians = (degrees: number) => (degrees * Math.PI) / 180;

export function toRgb([l, c, h]: [number, number, number]): Rgb {
  const a = c * Math.cos(radians(h)), b = c * Math.sin(radians(h));
  const [x, y, z] = [l + 0.3963377774 * a + 0.2158037573 * b, l - 0.1055613458 * a - 0.0638541728 * b,
    l - 0.0894841775 * a - 1.291485548 * b].map((v) => v ** 3);
  return [4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z, -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z,
    -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z].map((v) => {
    const on = Math.min(1, Math.max(0, v));
    return on <= 0.0031308 ? on * 12.92 : 1.055 * on ** (1 / 2.4) - 0.055;
  }) as Rgb;
}

const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

/** The oklch hue of a colour written 0 to 255. */
export function hueOf(colour: Colour): number {
  const [r, g, b] = colour.map((v) => linear(v / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const across = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, up = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return ((Math.atan2(up, across) * 180) / Math.PI + 360) % 360;
}

/** A tone: the part of the wheel a song's colours are moved into, and how strong they are. */
export type Tone = { id: string; name: string; says: string; middle: number; reach: number; much: number;
  /** How far a song's next colour is from the one before it; close by unless it is given. */ step?: number;
  /** The one theme it has, when it is not made for both. */ only?: ThemeName;
  /** Its own shades, where it does not take everyone's. */ shades?: Partial<Record<ThemeName, Shades>> };
export const TONES = [
  { id: "cold", name: "Cold", says: "From ice to dusk blue.", middle: 235, reach: 45, much: 1 },
  { id: "ocean", name: "Ocean", says: "Sea green to deep blue, with coral.", middle: 208, reach: 24, much: 1.3 },
  { id: "violet", name: "Violet", says: "From blue violet to orchid.", middle: 305, reach: 30, much: 1.2 },
  { id: "neon", name: "Neon", says: "Glowing tubes in two colours, cyan to hot pink. Always dark.", middle: 275, reach: 85, much: 1.5, step: 45, only: "dark", shades: { light: NEON, dark: NEON } },
  { id: "pastel", name: "Pastel", says: "Soft, in any colour the cover has. Always light.", middle: 180, reach: 180, much: 0.55, only: "light", shades: { light: PASTEL } },
  { id: "warm", name: "Warm", says: "From rose to amber.", middle: 45, reach: 35, much: 1.15 },
  { id: "starlight", name: "Starlight", says: "Night blue and moonlight. Always dark.", middle: 264, reach: 24, much: 1.4, only: "dark", shades: { light: STARLIGHT, dark: STARLIGHT } },
  { id: "galaxy", name: "Galaxy", says: "Clouds from violet to rose, and a little ice blue. Always dark.", middle: 312, reach: 48, much: 1.3, step: 27, only: "dark", shades: { light: GALAXY, dark: GALAXY } },
] as const satisfies readonly Tone[];
export type ToneName = (typeof TONES)[number]["id"];
/** What is chosen in the settings: a theme. Classic only changes its tint; each of the others has a design file in app/. */
export const FAMILIES = [
  { id: "classic", name: "Classic", says: "Quiet, in three tints.", tones: ["cold", "violet", "warm"] },
  { id: "ocean", name: "Ocean", says: "Light in the water, by day or by night.", tones: ["ocean"] },
  { id: "starlight", name: "Starlight", says: "A night in the mountains. Always dark.", tones: ["starlight"] },
  { id: "galaxy", name: "Galaxy", says: "Clouds of light. Always dark.", tones: ["galaxy"] },
  { id: "neon", name: "Neon", says: "Signs on a brick wall. Always dark.", tones: ["neon"] },
  { id: "pastel", name: "Pastel", says: "Paper clouds and sun. Always light.", tones: ["pastel"] },
] as const satisfies readonly { id: string; name: string; says: string; tones: readonly ToneName[] }[];
export type FamilyName = (typeof FAMILIES)[number]["id"];
export const familyOf = (tone: Tone) => FAMILIES.find((f) => (f.tones as readonly string[]).includes(tone.id)) ?? FAMILIES[0];
/** What its light and its dark are called. */
export const timesOf = (tone: Tone) => (tone.id === "ocean" ? { name: "Time of day", light: "Day", dark: "Night" } : { name: "Light or dark", light: "Light", dark: "Dark" });
export const COLD: Tone = TONES[0];
/** What everybody wears until they choose: it has a day and a night, so it can follow the device (D176). */
export const OCEAN: Tone = TONES[1];
export const toneOf = (kept: string | null): Tone => TONES.find((t) => t.id === kept) ?? OCEAN;
export const bandOf = ({ middle, reach }: Tone): [number, number] => [middle - reach, middle + reach];
const within = (hue: number, tone: Tone, edge = 0) => { const [from, to] = bandOf(tone); return Math.min(to - edge, Math.max(from + edge, hue)); };

/** Any hue, moved into a profile's part of the wheel without a jump. One that has the whole wheel leaves it as it is. */
export const intoTone = (hue: number, { middle, reach }: Tone) => (reach >= 180 ? hue : middle + (reach - 5) * Math.sin(radians(hue - middle)));
export const coldHue = (hue: number) => intoTone(hue, COLD);
/** Before a song is picked. */
export const restingOf = ({ middle, reach }: Tone): Hues => [middle, middle - Math.min(23, reach / 2), middle + Math.min(23, reach / 2)];

/** Three neighbours for a song, led by its cover, or by its name when it has none. */
export function songHues(cover: Colour[] | null, name: string, tone: Tone = COLD): Hues {
  let first: number;
  if (cover?.length) first = intoTone(hueOf(cover[0]), tone);
  else {
    let hash = 2166136261;
    for (const letter of name) hash = Math.imul(hash ^ letter.codePointAt(0)!, 16777619) >>> 0;
    const [from, to] = bandOf(tone);
    first = from + 10 + (hash % Math.round(to - from - 19));
  }
  // the others lean towards the cover's next colours, but stay near enough to blend cleanly
  const step = tone.step ?? Math.min(16, tone.reach / 2.6), way = !tone.step && cover && cover.length > 1 && intoTone(hueOf(cover[1]), tone) < first ? -1 : first > tone.middle ? -1 : 1;
  return [first, first + way * step, first + way * step * 2].map((h) => within(h, tone)) as Hues;
}

/** The hues for the next song, moved if they are too much like the last one's to notice. */
export function apart(hues: Hues, before: number, tone: Tone = COLD): Hues {
  const LEAST = 14, [from, to] = bandOf(tone), inside = (h: number) => h >= from && h <= to;
  const moved = (by: number) => hues.map((h) => within(h + by, tone)) as Hues;
  if (Math.abs(hues[0] - before) >= LEAST) return moved(0);
  const way = hues[0] >= before ? 1 : -1, first = before + (LEAST + 0.001) * (inside(before + way * LEAST) ? way : -way);
  return moved(first - hues[0]);
}

/** The colours of a song after `time` seconds: each pool moves on slowly, at its own pace. */
export const wander = (hues: Hues, time: number, tone: Tone = COLD) => hues.map((hue, i) => {
  const far = Math.min(18, tone.reach * 0.4);
  return within(hue, tone, far) + far * Math.sin((time * 2 * Math.PI) / (38 + i * 9) + i * 2.1);
}) as Hues;

/** The theme a page has: the one that was chosen, unless the profile has only one. */
export const themeOf = (chosen: ThemeName, tone: Tone): ThemeName => tone.only ?? chosen;
/** Light or dark as it was chosen, or as the device is. Without a theme that was chosen it is the device: Housetune wrote one down by itself on the first visit before D176. */
export type Said = ThemeName | "device";
export const saidOf = (theme: string | null, tone: string | null): Said => ((theme === "light" || theme === "dark") && TONES.some((t) => t.id === tone) ? theme : "device");
export const litOf = (said: Said, night: boolean): ThemeName => (said === "device" ? (night ? "dark" : "light") : said);
/** What a page wears, from what this browser kept. The script in app/layout.tsx says the same, for before anything is drawn. */
export function dressOf(theme: string | null, tone: string | null, night: boolean): { theme: ThemeName; tone?: ToneName } {
  const own = toneOf(tone);
  return { theme: themeOf(litOf(saidOf(theme, tone), night), own), ...(own.id !== COLD.id && { tone: own.id as ToneName }) };
}

/** A theme's colours in a profile: its own, or everyone's as strong as it wants them. */
export function shadesOf(theme: ThemeName, tone: Tone): Shades {
  const { floor, ink, pools, waiting } = THEMES[theme], as = ([l, c]: Shade): Shade => [l, c * tone.much];
  return tone.shades?.[theme] ?? { floor: as(floor), ink: as(ink), pools: pools.map(as) as Shades["pools"], waiting };
}
export const inks = (hues: Hues, theme: ThemeName, tone: Tone = COLD) => shadesOf(theme, tone).pools.map((p, i) => toRgb([...p, hues[i]])) as [Rgb, Rgb, Rgb];

export const mix = (under: Rgb, over: Rgb, amount: number) => under.map((v, i) => v + (over[i] - v) * amount) as Rgb;

export type Look = { ground: Rgb; first: Rgb; second: Rgb; third: Rgb };

/** What the fluid is drawn with. `dark` goes from 0, the light theme, to 1, the dark one. */
export function lookOf(hues: Hues, dark: number, tone: Tone = COLD): Look {
  const [light, night] = (["light", "dark"] as const).map((theme) => [toRgb([...shadesOf(theme, tone).floor, hues[0]]), ...inks(hues, theme, tone)]);
  const [ground, first, second, third] = light.map((colour, i) => mix(colour, night[i], dark));
  return { ground, first, second, third };
}

export function contrast(a: Rgb, b: Rgb): number {
  const light = ([r, g, bl]: Rgb) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(bl);
  const [x, y] = [light(a), light(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
