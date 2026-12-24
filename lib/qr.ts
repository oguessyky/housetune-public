// The code a phone reads from the screen (D87), as rows of dark and light. Only what a short address needs of the standard
// (ISO 18004): bytes, up to version 6, with the middle level of repair, so it still reads across a room.

/** For versions 1 to 6: how many blocks, how many bytes of text in each, and how many of repair. */
const SIZES = [[1, 16, 10], [1, 28, 16], [1, 44, 26], [2, 32, 18], [2, 43, 24], [4, 27, 16]] as const;

const EXP = new Uint8Array(510), LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x = (x << 1) ^ (x & 128 ? 0x11d : 0); }
const times = (a: number, b: number) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

/** The bytes that let a phone repair what it read badly. */
export function restOf(data: number[], many: number): number[] {
  let by = [1];
  for (let i = 0; i < many; i++) by = [...by, 0].map((n, k) => n ^ (k ? times(by[k - 1], EXP[i]) : 0));
  const left = [...data, ...new Array<number>(many).fill(0)];
  for (let i = 0; i < data.length; i++) { const lead = left[i]; by.forEach((n, k) => { left[i + k] ^= times(n, lead); }); }
  return left.slice(data.length);
}

const MASKS: ((y: number, x: number) => boolean)[] = [(y, x) => (y + x) % 2 === 0, (y) => y % 2 === 0, (_, x) => x % 3 === 0, (y, x) => (y + x) % 3 === 0, (y, x) => ((y >> 1) + Math.floor(x / 3)) % 2 === 0,
  (y, x) => (y * x) % 2 + (y * x) % 3 === 0, (y, x) => ((y * x) % 2 + (y * x) % 3) % 2 === 0, (y, x) => ((y + x) % 2 + (y * x) % 3) % 2 === 0];

/** How hard a picture is to read: long runs, blocks, what looks like a corner, and too much of one colour. */
function hard(m: boolean[][]): number {
  const n = m.length;
  let bad = 0, dark = 0;
  for (const turned of [false, true]) for (let i = 0; i < n; i++) {
    let run = 0, last: boolean | null = null, line = "";
    for (let j = 0; j < n; j++) {
      const on = turned ? m[j][i] : m[i][j];
      run = on === last ? run + 1 : 1; last = on; line += on ? "1" : "0";
      if (run === 5) bad += 3; else if (run > 5) bad++;
    }
    for (const like of ["10111010000", "00001011101"]) for (let k = line.indexOf(like); k >= 0; k = line.indexOf(like, k + 1)) bad += 40;
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { if (m[y][x]) dark++; if (y && x && m[y][x] === m[y - 1][x] && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x - 1]) bad += 3; }
  return bad + Math.floor(Math.abs((dark * 20) / (n * n) - 10)) * 10;
}

export function qrOf(text: string): boolean[][] | null {
  const bytes = [...new TextEncoder().encode(text)], version = SIZES.findIndex(([blocks, data]) => blocks * data >= bytes.length + 2) + 1;
  if (!version) return null;
  const [blocks, data, repair] = SIZES[version - 1], n = version * 4 + 17;

  const bits = ["0100", bytes.length.toString(2).padStart(8, "0"), ...bytes.map((b) => b.toString(2).padStart(8, "0"))].join("") + "0000", words = (bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2));
  for (let i = 0; words.length < blocks * data; i++) words.push(i % 2 ? 17 : 236);
  const parts = Array.from({ length: blocks }, (_, b) => words.slice(b * data, (b + 1) * data)), rests = parts.map((p) => restOf(p, repair));
  const mixed = (all: number[][]) => all[0].flatMap((_, i) => all.map((p) => p[i])), stream = [...mixed(parts), ...mixed(rests)];

  const m: (boolean | null)[][] = Array.from({ length: n }, () => new Array<boolean | null>(n).fill(null));
  const ring = (cy: number, cx: number, far: number, light: number) => {
    for (let y = -far; y <= far; y++) for (let x = -far; x <= far; x++) if (m[cy + y]?.[cx + x] !== undefined) { const d = Math.max(Math.abs(y), Math.abs(x)); m[cy + y][cx + x] = d !== light && d !== 4; }
  };
  for (const [y, x] of [[3, 3], [3, n - 4], [n - 4, 3]]) ring(y, x, 4, 2);
  if (version > 1) ring(n - 7, n - 7, 2, 1);
  for (let i = 8; i < n - 8; i++) m[6][i] = m[i][6] = i % 2 === 0;
  const format = (mask: number) => {      // level M is 00, so only the mask is said
    let left = mask << 10;
    for (let i = 14; i >= 10; i--) if ((left >> i) & 1) left ^= 0b10100110111 << (i - 10);
    const says = ((mask << 10) | left) ^ 0b101010000010010, bit = (i: number) => ((says >> (14 - i)) & 1) === 1;
    for (let i = 0; i < 15; i++) {
      if (i < 8) m[8][i < 6 ? i : i + 1] = bit(i); else m[i === 8 ? 7 : 14 - i][8] = bit(i);
      if (i < 7) m[n - 1 - i][8] = bit(i); else m[8][n - 15 + i] = bit(i);
    }
    m[n - 8][8] = true;
  };
  format(0);
  const free: [number, number][] = [];
  for (let right = n - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right--;
    for (let i = 0; i < n; i++) for (const x of [right, right - 1]) { const y = up ? n - 1 - i : i; if (m[y][x] === null) free.push([y, x]); }
  }
  let best: { bad: number; as: boolean[][] } | null = null;
  MASKS.forEach((mask, k) => {
    format(k);
    free.forEach(([y, x], i) => { m[y][x] = (((stream[i >> 3] ?? 0) >> (7 - (i & 7))) & 1) === 1 !== mask(y, x); });
    const as = m.map((row) => row.map(Boolean)), bad = hard(as);
    if (!best || bad < best.bad) best = { bad, as };
  });
  return best!.as;
}
