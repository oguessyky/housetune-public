import type { FamilyName } from "./theme.ts";

// The pictures of the pages that stand in for one that is not here, or that broke: two for each theme. The app shows them
// (components/Adrift.tsx) and so does the help site (site/build.mjs), which lets no style stand in a page: so the colours are in the
// drawings, and what moves has a class. Classic takes the colour of its words, because it has three tints.

const star = (x: number, y: number, r: number) => `<circle cx="${x}" cy="${y}" r="${r * 3.4}" fill="url(#starlight-halo)"/><path d="M${x} ${y - r * 2.1}Q${x + r * 0.22} ${y - r * 0.22} ${x + r * 2.1} ${y}Q${x + r * 0.22} ${y + r * 0.22} ${x} ${y + r * 2.1}Q${x - r * 0.22} ${y + r * 0.22} ${x - r * 2.1} ${y}Q${x - r * 0.22} ${y - r * 0.22} ${x} ${y - r * 2.1}Z" fill="oklch(0.97 0.035 88)"/>`;
/** A glass tube: the light around it, the coloured gas, and its white-hot middle. Without a colour it is off. */
const tube = (d: string, gas?: string) => gas
  ? `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${d}" stroke="${gas}" stroke-width="22" opacity="0.1"/><path d="${d}" stroke="${gas}" stroke-width="13" opacity="0.22"/><path d="${d}" stroke="${gas}" stroke-width="6.5"/><path d="${d}" stroke="oklch(0.985 0.02 320)" stroke-width="2.4"/></g>`
  : `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${d}" stroke="oklch(0.36 0.05 285)" stroke-width="6.5"/><path d="${d}" stroke="oklch(0.56 0.05 285)" stroke-width="1.6"/></g>`;
const PINK = "oklch(0.7 0.25 350)", CYAN = "oklch(0.8 0.15 210)";

/** A boat folded from a sheet of music. */
const BOAT = `<path d="M160 34L216 138H104Z" fill="oklch(0.985 0.012 90)"/><path d="M160 34L216 138H160Z" fill="oklch(0.89 0.03 220)"/>
<path d="M58 116L104 138H216L262 116L226 184H94Z" fill="oklch(0.965 0.016 90)"/><path d="M58 116L104 138L94 184Z" fill="oklch(0.86 0.035 220)"/><path d="M262 116L216 138L226 184Z" fill="oklch(0.86 0.035 220)"/>
<g stroke="oklch(0.62 0.05 235)" stroke-width="1.4" fill="none"><path d="M110 149H210M109 156H211M108 163H212M107 170H213"/></g>
<g fill="oklch(0.55 0.15 32)"><ellipse cx="130" cy="167" rx="5.4" ry="4" transform="rotate(-20 130 167)"/><ellipse cx="156" cy="160" rx="5.4" ry="4" transform="rotate(-20 156 160)"/><ellipse cx="184" cy="164" rx="5.4" ry="4" transform="rotate(-20 184 164)"/><path d="M134 166V147H136V166ZM160 159V141H162V159ZM188 163V144H190V163Z"/></g>`;
const RIPPLES = `<g fill="none" stroke-linecap="round" stroke-width="4"><path d="M36 190q15-10 31 0t31 0 31 0 31 0 31 0 31 0 31 0 31 0" stroke="oklch(0.99 0.02 195 / 0.92)"/><path d="M76 207q15-9 31 0t31 0 31 0 31 0 31 0" stroke="oklch(0.99 0.02 195 / 0.55)"/><path d="M118 222q15-8 31 0t31 0 31 0" stroke="oklch(0.99 0.02 195 / 0.3)"/></g>`;

const SPHERE = `<radialGradient id="galaxy-body" cx="0.34" cy="0.28" r="0.85"><stop offset="0" stop-color="oklch(0.95 0.05 60)"/><stop offset="0.45" stop-color="oklch(0.82 0.12 15)"/><stop offset="1" stop-color="oklch(0.48 0.17 330)"/></radialGradient>`;
const PLANE = `<path d="M62 96L262 40L176 176L146 128Z" fill="oklch(0.99 0.008 90)"/><path d="M262 40L146 128L150 178L176 150Z" fill="oklch(0.88 0.06 20)"/><path d="M262 40L146 128L62 96Z" fill="oklch(0.965 0.02 90)"/><path d="M262 40L176 176L158 142Z" fill="oklch(0.985 0.01 90)"/>`;
const HALF = "M0 -70A70 70 0 0 0 0 70L-7 48L6 26L-8 4L7 -18L-6 -44Z";

/** For each theme (FAMILIES in lib/theme.ts): `lost`, for an address that leads nowhere, and `broken`. Each is 320 by 240. */
export const DRAWN: Record<FamilyName, { lost: string; broken: string }> = {
  // a sleeve whose record is not in it; and a record in two pieces
  classic: {
    lost: `<g fill="currentColor"><rect x="52" y="46" width="150" height="150" rx="8" opacity="0.2"/><path d="M52 54a8 8 0 0 1 8-8h134a8 8 0 0 1 8 8v3H52Z" opacity="0.35"/><path d="M118 146a13 10 0 1 1-6-8V92l40-9v52a13 10 0 1 1-6-8v-29l-28 6Z" opacity="0.8"/></g>
<g class="drift" fill="none" stroke="currentColor"><path d="M208 56a66 66 0 0 1 0 130" stroke-width="3" stroke-dasharray="1 9" stroke-linecap="round"/><path d="M208 98a24 24 0 0 1 0 46" stroke-width="3" stroke-dasharray="1 8" stroke-linecap="round" opacity="0.7"/></g>`,
    broken: `<g fill="currentColor"><g class="drift"><g transform="translate(148 122) rotate(-9)"><path d="${HALF}" opacity="0.32"/><g fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.55"><path d="M-8 -57A57 57 0 0 0 -8 57M-8 -46A47 47 0 0 0 -8 46"/></g><path d="M-6 -24A24 24 0 0 0 -7 24L6 26L-8 4L7 -18Z" opacity="0.8"/></g></g>
<g transform="translate(174 116) rotate(171)"><path d="M0 -70A70 70 0 0 0 0 70L7 44L-6 18L8 -4L-6 -26L7 -48Z" opacity="0.32"/><g fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.55"><path d="M-4 -57A57 57 0 0 0 -4 57M-4 -46A47 47 0 0 0 -4 46"/></g><path d="M-3 -24A24 24 0 0 0 -4 24L-6 18L8 -4Z" opacity="0.8"/></g></g>`,
  },
  // a boat of paper far out; and one that goes under
  ocean: {
    lost: `<g class="afloat">${BOAT}</g>${RIPPLES}`,
    broken: `<defs><clipPath id="ocean-line"><path d="M0 0H320V186H0Z"/></clipPath></defs><g clip-path="url(#ocean-line)"><g class="afloat"><g transform="translate(20 62) rotate(24 160 130)">${BOAT}</g></g></g>
<g fill="none" stroke="oklch(0.99 0.02 195 / 0.85)" stroke-width="3"><circle cx="70" cy="150" r="7"/><circle cx="88" cy="122" r="4.5"/><circle cx="62" cy="104" r="3"/></g>${RIPPLES}`,
  },
  // stars that stand together as a note, and the one that fell out of it; and a cloud before the moon. Light only: nothing here is drawn as a line (D81)
  starlight: {
    lost: `<defs><radialGradient id="starlight-halo"><stop offset="0" stop-color="oklch(0.92 0.07 86 / 0.75)"/><stop offset="0.35" stop-color="oklch(0.88 0.07 86 / 0.2)"/><stop offset="1" stop-color="oklch(0.88 0.07 86 / 0)"/></radialGradient><linearGradient id="starlight-tail" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="oklch(0.95 0.05 88 / 0)"/><stop offset="1" stop-color="oklch(0.95 0.05 88 / 0.85)"/></linearGradient></defs>
${[[112, 164, 6], [130, 174, 3.4], [96, 176, 3.8], [108, 188, 3.2], [126, 142, 3.4], [126, 118, 4.2], [126, 94, 3.2], [126, 68, 6.4], [150, 61, 3.4], [174, 55, 4], [198, 48, 6], [198, 74, 3.2], [198, 98, 4], [198, 122, 3.2]].map(([x, y, r]) => star(x, y, r)).join("")}
<g class="drift"><path d="M292 96Q262 128 228 172L233 176Q264 132 292 96Z" fill="url(#starlight-tail)"/>${star(229, 176, 7.5)}</g>`,
    broken: `<defs><radialGradient id="starlight-moon" cx="0.4" cy="0.36" r="0.75"><stop offset="0" stop-color="oklch(0.97 0.035 88)"/><stop offset="0.7" stop-color="oklch(0.89 0.06 84)"/><stop offset="1" stop-color="oklch(0.74 0.07 78)"/></radialGradient><radialGradient id="starlight-air"><stop offset="0.3" stop-color="oklch(0.88 0.07 86 / 0.42)"/><stop offset="1" stop-color="oklch(0.88 0.07 86 / 0)"/></radialGradient><filter id="starlight-soft" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="7"/></filter></defs>
<circle cx="160" cy="100" r="104" fill="url(#starlight-air)"/><circle cx="160" cy="100" r="54" fill="url(#starlight-moon)"/><g fill="oklch(0.76 0.055 82 / 0.55)"><ellipse cx="142" cy="84" rx="15" ry="11"/><ellipse cx="176" cy="76" rx="9" ry="7"/><ellipse cx="180" cy="98" rx="7" ry="6"/></g>
<g class="drift"><g filter="url(#starlight-soft)"><g fill="oklch(0.31 0.05 258)"><ellipse cx="116" cy="132" rx="62" ry="19"/><ellipse cx="196" cy="126" rx="70" ry="22"/><ellipse cx="156" cy="146" rx="102" ry="18"/></g><g fill="oklch(0.55 0.05 250 / 0.7)"><ellipse cx="186" cy="112" rx="38" ry="7"/><ellipse cx="118" cy="120" rx="30" ry="5"/></g></g></g>`,
  },
  // somebody with headphones on who floats away; and a planet that came apart
  galaxy: {
    lost: `<defs><radialGradient id="galaxy-suit" cx="0.32" cy="0.25" r="0.95"><stop offset="0" stop-color="oklch(0.98 0.012 300)"/><stop offset="0.55" stop-color="oklch(0.86 0.045 310)"/><stop offset="1" stop-color="oklch(0.56 0.12 320)"/></radialGradient><linearGradient id="galaxy-glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="oklch(0.88 0.08 200)"/><stop offset="0.4" stop-color="oklch(0.45 0.15 320)"/><stop offset="1" stop-color="oklch(0.22 0.09 300)"/></linearGradient></defs>
<path d="M36 196C70 232 104 176 78 160S86 116 136 140" fill="none" stroke="oklch(0.78 0.09 200)" stroke-width="4" stroke-linecap="round"/>
<g class="drift"><g transform="rotate(16 172 120)"><rect x="128" y="112" width="88" height="66" rx="16" fill="oklch(0.5 0.1 315)"/><g fill="none" stroke="url(#galaxy-suit)" stroke-width="23" stroke-linecap="round" stroke-linejoin="round"><path d="M146 134L112 148L96 122"/><path d="M198 134L234 126L248 98"/><path d="M160 176L150 208L126 218"/><path d="M186 176L198 206L226 208"/></g><rect x="138" y="110" width="68" height="76" rx="24" fill="url(#galaxy-suit)"/><rect x="156" y="142" width="32" height="18" rx="5" fill="oklch(0.42 0.13 320)"/><circle cx="164" cy="151" r="3.4" fill="oklch(0.86 0.105 8)"/><circle cx="175" cy="151" r="3.4" fill="oklch(0.88 0.08 200)"/>
<circle cx="172" cy="78" r="41" fill="url(#galaxy-suit)"/><ellipse cx="172" cy="81" rx="29" ry="24" fill="url(#galaxy-glass)"/><path d="M152 72Q158 63 169 62" fill="none" stroke="oklch(0.98 0.02 200 / 0.85)" stroke-width="4" stroke-linecap="round"/><path d="M129 78A43 43 0 0 1 215 78" fill="none" stroke="oklch(0.74 0.17 5)" stroke-width="7"/><rect x="121" y="66" width="16" height="28" rx="8" fill="oklch(0.82 0.13 8)"/><rect x="207" y="66" width="16" height="28" rx="8" fill="oklch(0.66 0.17 0)"/></g></g>`,
    broken: `<defs>${SPHERE}<radialGradient id="galaxy-heart"><stop offset="0" stop-color="oklch(0.98 0.04 80 / 0.95)"/><stop offset="0.3" stop-color="oklch(0.85 0.13 30 / 0.55)"/><stop offset="1" stop-color="oklch(0.68 0.2 350 / 0)"/></radialGradient><clipPath id="galaxy-left"><path d="M60 20H158L148 62L166 86L150 112L168 138L152 164L160 210H60Z"/></clipPath><clipPath id="galaxy-right"><path d="M260 20H158L148 62L166 86L150 112L168 138L152 164L160 210H260Z"/></clipPath></defs>
<circle cx="160" cy="118" r="92" fill="url(#galaxy-heart)"/><g class="drift"><g transform="translate(-13 5) rotate(-7 160 118)"><g clip-path="url(#galaxy-left)"><circle cx="160" cy="118" r="68" fill="url(#galaxy-body)"/><g fill="none" stroke="oklch(0.58 0.15 350 / 0.45)" stroke-width="7"><path d="M99 102Q128 114 170 108M104 143Q132 155 170 150"/></g></g></g></g>
<g transform="translate(14 -5) rotate(8 160 118)"><g clip-path="url(#galaxy-right)"><circle cx="160" cy="118" r="68" fill="url(#galaxy-body)"/><g fill="none" stroke="oklch(0.42 0.14 335 / 0.5)" stroke-width="7"><path d="M150 110Q190 108 219 95M150 152Q188 151 216 139"/></g></g></g><g fill="url(#galaxy-body)"><path d="M150 36l13-7 9 11-12 10Z"/><path d="M176 202l10-4 5 9-11 5Z"/><path d="M134 208l7-6 6 7-7 5Z"/></g>`,
  },
  // the sign of a note with one tube that came loose; and one that is not plugged in
  neon: {
    lost: `<g fill="oklch(0.42 0.05 285)"><circle cx="122" cy="52" r="4"/><circle cx="206" cy="34" r="4"/></g>${tube("M122 162V60L206 42V92", PINK)}${tube("M122 162A20 15 0 1 1 116 151", CYAN)}
<path d="M206 92C214 100 214 106 210 114" fill="none" stroke="oklch(0.46 0.04 285)" stroke-width="2.4"/><g class="drift"><g transform="rotate(24 210 114)">${tube("M210 116V152A20 15 0 1 1 204 141")}</g></g>`,
    broken: `${tube("M122 142V50L206 32V122")}${tube("M122 142A20 15 0 1 1 116 131")}${tube("M206 122A20 15 0 1 1 200 111")}
<g fill="none" stroke="oklch(0.5 0.05 285)" stroke-width="4" stroke-linecap="round"><path d="M102 157C102 214 150 208 158 196"/><path d="M286 206C262 214 236 206 222 196"/></g><g class="drift"><rect x="156" y="186" width="24" height="19" rx="4" transform="rotate(-6 168 195)" fill="oklch(0.44 0.06 285)" stroke="oklch(0.62 0.06 285)" stroke-width="2"/><path d="M181 189.500h9M181.500 199h9" stroke="oklch(0.8 0.02 285)" stroke-width="3" stroke-linecap="round"/></g>
<rect x="200" y="184" width="24" height="24" rx="6" fill="oklch(0.3 0.05 285)" stroke="oklch(0.62 0.06 285)" stroke-width="2"/>${tube("M194 178l5-13M184 176l-3-11", PINK)}`,
  },
  // a plane of paper that flew a loop and off the page; and a sheet that was torn, with tape on it
  pastel: {
    lost: `<path d="M20 206C70 222 128 214 126 178S70 160 82 196S150 214 172 176" fill="none" stroke="oklch(0.7 0.11 20)" stroke-width="5" stroke-linecap="round" stroke-dasharray="1 13"/>
<g class="afloat"><g fill="oklch(0.45 0.06 250 / 0.18)" transform="translate(5 9)"><path d="M62 96L262 40L176 176L150 178Z"/></g>${PLANE}</g>`,
    broken: `<g fill="oklch(0.45 0.06 250 / 0.18)"><path d="M84 40H158L150 66 162 92 148 118 160 146 150 174 156 204H84Z" transform="translate(-4 9) rotate(-6 120 120)"/><path d="M170 34H240V198H168L162 168 172 140 160 112 174 86 162 60Z" transform="translate(12 9) rotate(5 200 120)"/></g>
<g transform="translate(-8 0) rotate(-6 120 120)"><path d="M84 40H158L150 66 162 92 148 118 160 146 150 174 156 204H84Z" fill="oklch(0.99 0.008 90)"/><g stroke="oklch(0.86 0.05 220)" stroke-width="2.5"><path d="M98 66H146M98 90H154M98 114H146M98 138H154M98 162H148M98 186H150"/></g><path d="M128 146a13 10 0 1 1-5-7V92l8-2Z" fill="oklch(0.66 0.13 15)"/></g>
<g class="drift"><g transform="translate(8 0) rotate(5 200 120)"><path d="M170 34H240V198H168L162 168 172 140 160 112 174 86 162 60Z" fill="oklch(0.975 0.014 90)"/><g stroke="oklch(0.86 0.05 220)" stroke-width="2.5"><path d="M174 62H228M180 86H228M172 110H228M180 134H228M174 158H228M174 182H228"/></g><path d="M212 134a13 10 0 1 1-5-7V84l8-2Z" fill="oklch(0.66 0.13 15)"/></g></g>
<path d="M122 60L200 48L203 70L125 82Z" fill="oklch(0.86 0.1 90 / 0.82)"/>`,
  },
};

/** Every theme's picture in one piece of a page; the style sheet shows the one that is worn. */
export const drawings = (why: "lost" | "broken") => Object.entries(DRAWN).map(([id, d]) => `<svg data-for="${id}" viewBox="0 0 320 240" focusable="false">${d[why]}</svg>`).join("\n");

/** Where someone goes from here: to the music, and a guest of a party, who cannot come in there, to the party. The side is asked of the build itself and
    not of lib/side.ts: a file that these pages share with the others is no longer folded into them, and what only the admin's build calls would then be in the other. */
export const wayBack = (path: string, side = process.env.HOUSETUNE_SIDE) =>
  side === "listen" && path.split("/")[1] === "party" ? { to: "/party", says: "Back to the party" } : { to: "/", says: "Back to the music" };
