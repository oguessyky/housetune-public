// What each person chooses for themselves, kept in their browser. A new way to show lyrics or a new background is
// one more line here, and one more case in components/Backdrop.tsx or components/Lines.tsx.

export const STYLES = [
  { id: "glow", name: "Glow", says: "The line being sung glows." },
  { id: "flow", name: "Flow", says: "Large lines that move up as they are sung." },
  { id: "scene", name: "Scene", says: "One line at a time, in the picture." },
  { id: "caption", name: "Subtitle", says: "At the bottom, with room for a translation." },
] as const;
export const BACKGROUNDS = [
  { id: "cover", name: "Cover", says: "The cover, large. Easy on the battery." },
  { id: "fluid", name: "Fluid", says: "Moves along with the beat." },
    { id: "still", name: "Plain", says: "One colour. Nothing moves." },
] as const;
export type Style = (typeof STYLES)[number]["id"];
export type Background = (typeof BACKGROUNDS)[number]["id"];

export const styleOf = (kept: string | null): Style => STYLES.find((s) => s.id === kept)?.id ?? "glow";
/** The cover, unless someone chose. `old` is what the Fluid button that was on the stage left behind. */
export const backgroundOf = (kept: string | null, old: string | null): Background =>
  BACKGROUNDS.find((b) => b.id === kept)?.id ?? (old === "on" ? "fluid" : old === "off" ? "still" : "cover");

/** Whether a song that has a video plays with it. Karaoke does, unless it was turned off there. */
export const wantsFilm = (w: { film: boolean; sung: boolean; karaoke: boolean }) => (w.karaoke ? w.sung : w.film);
