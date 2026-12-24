// How a name sounds, written one way, so that people can type it in any of the ways they know.

const VOWELS = "aiueo";
const ROWS: [string, string][] = [["アイウエオ", ""], ["カキクケコ", "k"], ["ガギグゲゴ", "g"], ["サシスセソ", "s"], ["ザジズゼゾ", "z"],
  ["タチツテト", "t"], ["ダヂヅデド", "d"], ["ナニヌネノ", "n"], ["ハヒフヘホ", "h"], ["バビブベボ", "b"], ["パピプペポ", "p"],
  ["マミムメモ", "m"], ["ラリルレロ", "r"], ["ァィゥェォ", ""]];
const KANA: Record<string, string> = { ヤ: "ya", ユ: "yu", ヨ: "yo", ワ: "wa", ヰ: "i", ヱ: "e", ヲ: "o", ン: "n", ヴ: "bu", ャ: "ya", ュ: "yu", ョ: "yo", ヮ: "wa" };
for (const [row, first] of ROWS) [...row].forEach((k, i) => { KANA[k] = first + VOWELS[i]; });
Object.assign(KANA, { シ: "shi", ジ: "ji", チ: "chi", ツ: "tsu", ヂ: "ji", ヅ: "zu", フ: "fu" });

/** Japanese letters as Latin ones. Anything else is left as it is. */
export function latin(text: string): string {
  const kana = text.normalize("NFKC").replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
  let out = "", double = false;
  for (const c of kana) {
    if (c === "ッ") { double = true; continue; }
    if (c === "ー") continue;                          // a long sound is written as a short one
    let sound = KANA[c] ?? c;
    if ("ャュョ".includes(c) && /[^aiueo]i$/.test(out)) { out = out.slice(0, -1); if (/(sh|ch|j)$/.test(out)) sound = sound.slice(1); }
    else if ("ァィゥェォ".includes(c) && /[a-z][aiueo]$/.test(out)) out = out.slice(0, -1);
    out += double && KANA[c] ? sound[0] + sound : sound;
    double = false;
  }
  return out;
}

/** One way to write a sound: Tōkyō, toukyou and tokyo are the same, and so are nü and nv. */
export const fold = (text: string) => text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replaceAll("v", "u")
  .replace(/[^a-z0-9]/g, "").replace(/m(?=[bmp])/g, "n").replace(/([aiueo])\1+/g, "$1").replace(/ou/g, "o");

/** What someone typed, as it is looked for among the readings. Null: it can only be looked for as it is. */
export function asSounds(typed: string): string | null {
  return /\p{Script=Han}/u.test(typed) ? null : fold(latin(typed)) || null;
}
