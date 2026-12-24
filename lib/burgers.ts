import type { FamilyName } from "./theme.ts";

/** One line of the menu's button: how it runs, and what sits on it. */
export type Line = { line: string; on?: string };
const star = (x: number, y: number, r = 2) => `M${x} ${y - r}Q${x + r * 0.12} ${y - r * 0.12} ${x + r} ${y} ${x + r * 0.12} ${y + r * 0.12} ${x} ${y + r} ${x - r * 0.12} ${y + r * 0.12} ${x - r} ${y} ${x - r * 0.12} ${y - r * 0.12} ${x} ${y - r}z`;
const ball = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0z`;
const wave = (y: number) => `M2.500 ${y}q2.400-3.200 4.750 0t4.750 0 4.750 0 4.750 0`;
const tube = (y: number) => `M5 ${y - 1.7}h14a1.700 1.700 0 0 1 0 3.400H5a1.700 1.700 0 0 1 0-3.400z`;
const orbit = (y: number) => `M2.500 ${y + 1.6}C7 ${y - 2.6} 17 ${y - 2.6} 21.500 ${y + 1.6}`;

/** The three lines of a menu, as each theme would draw them: bars, waves, stars joined to signs, orbits, glass tubes and crayon. */
export const BURGERS: Record<FamilyName, [Line, Line, Line]> = {
  classic: [{ line: "M4 6.500h16" }, { line: "M4 12h16" }, { line: "M4 17.500h10" }],
  ocean: [{ line: wave(6) }, { line: wave(12) }, { line: wave(18) }],
  starlight: [{ line: "M4 7l7-2.200 9 2", on: star(4, 7) + star(11, 4.8, 1.5) + star(20, 6.8, 1.7) },
    { line: "M4 12.600l9 1 7-2.200", on: star(4, 12.6, 1.6) + star(13, 13.6, 2.1) + star(20, 11.4, 1.5) },
    { line: "M4 18.800l6-1.400 10 1.800", on: star(4, 18.8, 1.8) + star(10, 17.4, 1.5) + star(20, 19.2, 2) }],
  galaxy: [{ line: orbit(6), on: ball(7.4, 4.6, 2) }, { line: orbit(12), on: ball(16.4, 10.5, 2.4) }, { line: orbit(18), on: ball(10.4, 15.6, 1.7) }],
  neon: [{ line: tube(5.5) }, { line: tube(12) }, { line: tube(18.5) }],
  pastel: [{ line: "M4 6.800c4.500-1.600 9.500.9 16-1" }, { line: "M4 12.300c5 1 9.500-1.400 16-.2" }, { line: "M4 18.200c5.500-1.500 10 .9 15.500-.7" }],
};
