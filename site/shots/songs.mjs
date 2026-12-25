// The made-up music that the pictures of the help site show: invented titles, invented words, covers drawn here, and sound that ffmpeg hums.
// Nothing of it is anyone's song.
const page = (floor, body, more = "") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800">
<defs>${more}<filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0.55 -0.2"/></filter></defs>
<rect width="800" height="800" fill="${floor}"/>${body}<rect width="800" height="800" filter="url(#grain)" opacity="0.28"/></svg>`;
const wave = (y, high, fill, shift = 0) => `<path d="M${-200 + shift} ${y}${Array.from({ length: 7 }, () => `q50 ${-high} 100 0t100 0`).join("")}V800H-200Z" fill="${fill}"/>`;
const many = (n, make) => Array.from({ length: n }, (_, i) => make(i)).join("");
/** The same numbers each time, so a picture that is taken again differs only where the app does. */
const some = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };

const COVERS = {
  boats: page("#12344d", `<circle cx="545" cy="270" r="150" fill="#ff8a5c"/><circle cx="545" cy="270" r="196" fill="#ff8a5c" opacity="0.16"/>
${wave(470, 26, "#1c5470")}${wave(530, 30, "#23698a", 60)}
<g transform="translate(330 505) rotate(-5)"><path d="M-170 -20L0 -190 170 -20Z" fill="#fff6e6"/><path d="M0 -190L170 -20H40Z" fill="#e3d6c2"/><path d="M-235 -50L-150 62H150L235 -50 0 -8Z" fill="#fffdf7"/><path d="M0 -8L235 -50 150 62H0Z" fill="#ecdfcb"/></g>
${wave(590, 32, "#2f86a6")}${wave(665, 34, "#4aa8c0", 80)}${wave(740, 30, "#83cbd4", 20)}`),
  roof: page("#e9b44c", `<g transform="rotate(-16 400 400)">${many(16, (i) => `<rect x="${-160 + i * 72}" y="330" width="40" height="760" fill="#2d4654"/><rect x="${-120 + i * 72}" y="330" width="32" height="760" fill="#48697a"/>`)}<rect x="-200" y="306" width="1300" height="34" fill="#c4512d"/></g>
${many(46, (i) => `<path d="M${some(i, 1) * 860 - 20} ${some(i, 2) * 300 - 30}l-14 54" stroke="#fff6e0" stroke-width="7" stroke-linecap="round" opacity="0.85"/>`)}`),
  tram: page("#f2a7a0", `<rect y="520" width="800" height="280" fill="#5b3a5e"/><path d="M0 520V380h90v-70h110v110h80V330h130v90h100V290h120v130h170v100Z" fill="#c9707e"/>
<path d="M0 205H800M400 205L330 330M400 205L470 330" stroke="#5b3a5e" stroke-width="6"/><rect x="150" y="330" width="500" height="270" rx="38" fill="#ffd25e"/><rect x="150" y="500" width="500" height="44" fill="#d9543f"/>
${many(4, (i) => `<rect x="${190 + i * 110}" y="372" width="86" height="96" rx="12" fill="#fff3d6"/>`)}<circle cx="260" cy="606" r="36" fill="#2c1d31"/><circle cx="540" cy="606" r="36" fill="#2c1d31"/><path d="M0 646H800" stroke="#f2a7a0" stroke-width="8"/>`),
  moth: page("#16302b", `<circle cx="400" cy="390" r="290" fill="#f5d57a" opacity="0.14"/><circle cx="400" cy="390" r="190" fill="#f5d57a" opacity="0.24"/>
${[1, -1].map((s) => `<g transform="translate(400 400) scale(${s} 1)"><path d="M6 -40C90 -230 300 -240 320 -150 330 -60 170 20 6 20Z" fill="#e9dcc0"/><path d="M6 10C120 20 230 90 190 180 150 250 40 170 6 70Z" fill="#c99a5b"/><circle cx="205" cy="-125" r="34" fill="#16302b"/><circle cx="205" cy="-125" r="15" fill="#e8743b"/><path d="M4 -90C30 -170 60 -200 100 -214" fill="none" stroke="#e9dcc0" stroke-width="8" stroke-linecap="round"/></g>`).join("")}
<ellipse cx="400" cy="400" rx="24" ry="112" fill="#7a5230"/>`),
  orange: page("#fbe9cf", `<circle cx="400" cy="330" r="190" fill="#f07f2e"/><path d="M400 330L400 140A190 190 0 0 1 565 235ZM400 330L565 425A190 190 0 0 1 400 520ZM400 330L235 425A190 190 0 0 1 235 235Z" fill="#ffb45c"/>
<path d="M560 440C640 560 480 640 360 600 220 556 170 660 270 712 350 750 450 716 520 740" fill="none" stroke="#f07f2e" stroke-width="58" stroke-linecap="round"/><path d="M560 440C640 560 480 640 360 600 220 556 170 660 270 712 350 750 450 716 520 740" fill="none" stroke="#ffe0b0" stroke-width="18" stroke-linecap="round"/>`),
  porch: page("#241b3d", `${many(40, (i) => `<circle cx="${some(i, 3) * 800}" cy="${some(i, 4) * 380}" r="${1.5 + some(i, 5) * 3}" fill="#e9dcff"/>`)}<path d="M0 620Q400 540 800 620V800H0Z" fill="#120d22"/>
<path d="M190 380L400 220 610 380V640H190Z" fill="#3b2d5f"/><path d="M160 396L400 206 640 396" fill="none" stroke="#120d22" stroke-width="26"/><path d="M340 640L200 800H600L460 640Z" fill="#ffc75f" opacity="0.5"/><rect x="340" y="430" width="120" height="210" fill="#ffd98a"/><circle cx="400" cy="398" r="17" fill="#fff2cc"/><circle cx="400" cy="398" r="60" fill="#ffc75f" opacity="0.28"/>`),
  stars: page("#101a44", `${many(70, (i) => `<circle cx="${some(i, 6) * 800}" cy="${some(i, 7) * 560}" r="${1.4 + some(i, 8) * 2.6}" fill="#cfe0ff" opacity="${0.4 + some(i, 9) * 0.6}"/>`)}
<path d="M150 420L270 260 400 330 520 180 660 250 600 410 400 330" fill="none" stroke="#9fc0ff" stroke-width="4"/>${[[150, 420], [270, 260], [400, 330], [520, 180], [660, 250], [600, 410]].map(([x, y]) => `<path d="M${x} ${y - 30}q4 26 30 30 -26 4 -30 30 -4 -26 -30 -30 26 -4 30 -30z" fill="#fff4cf"/>`).join("")}
<path d="M0 640Q180 520 380 620T800 560V800H0Z" fill="#2b3f86"/><path d="M0 720Q240 610 480 700T800 660V800H0Z" fill="#0b1130"/>`),
  rocket: page("#7fc4b8", `<circle cx="620" cy="190" r="86" fill="#fff1c9"/>${many(3, (i) => `<ellipse cx="${200 + i * 200}" cy="${740 - (i % 2) * 24}" rx="190" ry="96" fill="#f6fbf4"/>`)}
<g transform="translate(390 400) rotate(18)"><path d="M-60 170L0 330 60 170Z" fill="#ff7a4d"/><path d="M-30 170L0 262 30 170Z" fill="#ffd35c"/><path d="M-92 180V-60Q-92 -210 0 -290 92 -210 92 -60V180Z" fill="#d3a26a"/><path d="M0 -290Q92 -210 92 -60V180H20V-272Z" fill="#b98550"/><path d="M-92 60L-168 200H-92ZM92 60L168 200H92Z" fill="#8a5c33"/><circle cy="-70" r="46" fill="#24505a"/><circle cy="-70" r="46" fill="none" stroke="#fff1c9" stroke-width="13"/></g>`),
  kite: page("#4f9fe0", `<ellipse cx="190" cy="620" rx="230" ry="70" fill="#e8f4ff"/><ellipse cx="610" cy="700" rx="280" ry="86" fill="#fff"/>
${[[470, 250, 1.5, "#ff5d5d", "#ffd23f", 14], [215, 190, 0.8, "#fff", "#2b3a67", -12], [650, 470, 0.6, "#2b3a67", "#ff9f43", 26]].map(([x, y, s, a, b, r]) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})"><path d="M0 -110L78 0 0 130Z" fill="${a}"/><path d="M0 -110L-78 0 0 130Z" fill="${b}"/><path d="M0 130C40 180 -50 210 0 260 40 300 -30 320 -10 350" fill="none" stroke="#fff" stroke-width="6"/></g>`).join("")}`),
  ferry: page("#0e2733", `<circle cx="200" cy="170" r="62" fill="#f4e8c1"/><path d="M0 430H800V800H0Z" fill="#0a1b26"/><path d="M130 430L170 340H640L700 430Z" fill="#e6584a"/><rect x="230" y="270" width="330" height="72" fill="#f4e8c1"/><rect x="300" y="214" width="180" height="58" fill="#cfc09a"/><rect x="410" y="150" width="46" height="66" fill="#e6584a"/>
${many(7, (i) => `<rect x="${246 + i * 44}" y="290" width="26" height="28" fill="#0e2733"/>`)}${many(13, (i) => `<rect x="${140 + i * 42}" y="${456 + some(i, 11) * 20}" width="${10 + some(i, 12) * 12}" height="${90 + some(i, 13) * 210}" rx="6" fill="${i % 3 ? "#ffc861" : "#e6584a"}" opacity="0.72"/>`)}`),
  stereo: page("#e4e0f3", `${[[270, "#3c3f8f"], [530, "#d9486e"]].map(([x, c]) => many(5, (i) => `<circle cx="${x}" cy="400" r="${230 - i * 46}" fill="none" stroke="${c}" stroke-width="19" opacity="${0.92 - i * 0.05}"/>`)).join("")}`),
  light: page("#f6c9a8", `<circle cx="180" cy="230" r="80" fill="#fff4dc"/><path d="M500 210L800 90V330Z" fill="#fff4dc" opacity="0.6"/><path d="M0 610Q300 560 800 630V800H0Z" fill="#2d6b74"/><path d="M280 640Q460 520 640 640T900 760V800H200Z" fill="#23434d"/>
<path d="M385 620L412 260H508L535 620Z" fill="#fff"/><path d="M405 350H515L521 430H399ZM393 510H527L535 620H385Z" fill="#d8493f"/><rect x="400" y="196" width="120" height="66" fill="#ffd66b"/><path d="M388 198L460 130 532 198Z" fill="#23434d"/><rect x="388" y="256" width="144" height="16" fill="#23434d"/>`),
};

const BOATS = [["Paper boats on a kitchen floor", 14], ["Somebody hums behind the door", 19], ["The kettle keeps a steady time", 24], ["And every spoon begins to rhyme", 29],
  ["Turn the light down, let it run", 36], ["The tide comes in for everyone", 41], ["Paper boats and a borrowed tune", 46], ["We will be sailing very soon", 51],
  ["Fold the map and fold the sky", 60], ["Nobody here is asking why", 65], ["The moon has left her lantern on", 70], ["We'll be across the bay by dawn", 75]];
const stamp = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${(s % 60).toFixed(2).padStart(5, "0")}`;
/** Each word with its own time, as the listening AI would write it. */
export const lrc = (lines) => lines.map(([text, at]) => `[${stamp(at)}]${text.split(" ").map((w, i) => `<${stamp(at + i * 0.58)}>${w}`).join(" ")}`).join("\n");

export const SONGS = [
  { file: "boats", title: "Paper Boats", artist: "The Made Ups", album: "Small Weather", seconds: 204, low: 55, gap: 0.6, words: BOATS },
  { file: "roof", title: "Tin Roof", artist: "The Made Ups", album: "Small Weather", seconds: 187, low: 62, gap: 0.5 },
  { file: "rocket", title: "Cardboard Rocket", artist: "The Made Ups", album: "Small Weather", seconds: 221, low: 58, gap: 0.48 },
  { file: "tram", title: "Slow Tram Home", artist: "Oona Vale", album: "Last Stop", seconds: 246, low: 49, gap: 0.75 },
  { file: "moth", title: "Moth Season", artist: "Oona Vale", album: "Last Stop", seconds: 198, low: 65, gap: 0.66 },
  { file: "stereo", title: "Rain in Stereo", artist: "Oona Vale", album: "Last Stop", seconds: 232, low: 52, gap: 0.55 },
  { file: "orange", title: "Orange Peel Sunday", artist: "Kettle and Moon", album: "Leftovers", seconds: 175, low: 60, gap: 0.52 },
  { file: "porch", title: "Porch Light", artist: "Kettle and Moon", album: "Leftovers", seconds: 214, low: 55, gap: 0.8 },
  { file: "light", title: "The Lighthouse Day Off", artist: "Kettle and Moon", album: "Leftovers", seconds: 193, low: 57, gap: 0.6 },
  { file: "kite", title: "Kite Weather", artist: "Paper Lantern Club", album: "Outdoors", seconds: 181, low: 61, gap: 0.46 },
  { file: "ferry", title: "Night Ferry", artist: "Paper Lantern Club", album: "Outdoors", seconds: 259, low: 50, gap: 0.7 },
  { file: "stars", title: "星の歌", artist: "夜の人", album: "夜の人", seconds: 240, low: 54, gap: 0.72 },
].map((s) => ({ ...s, cover: COVERS[s.file] }));
