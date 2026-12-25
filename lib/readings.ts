import path from "node:path";
import kuromoji from "kuromoji";
import { pinyin } from "pinyin-pro";
import { fold, latin } from "./sounds.ts";


const HAN = /\p{Script=Han}/u, KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;

/** Opens the dictionaries, which takes a second and much memory. */
async function dictionary(): Promise<kuromoji.Tokenizer<kuromoji.IpadicFeatures>> {
  const dicPath = path.join(import.meta.dirname, "..", "node_modules", "kuromoji", "dict");
  return new Promise((done, fail) => kuromoji.builder({ dicPath }).build((e, t) => (e ? fail(e) : done(t))));
}

/** Gives what writes a line of a song in Latin letters, the way it sounds, word by word (D143): "" for one that is in them already. */
export async function sayer(): Promise<(line: string, language: string) => string> {
  let words: kuromoji.Tokenizer<kuromoji.IpadicFeatures> | null = null;
  const open = await dictionary().catch(() => null); words = open;
  return (line, language) => {
    const text = line.normalize("NFKC");
    if (!HAN.test(text) && !KANA.test(text)) return "";
    if (language !== "ja" && !KANA.test(text)) return pinyin(text, { nonZh: "consecutive" }).replace(/\s+/g, " ").trim();
    if (!words) return "";
    const said: string[] = [];
    for (const w of words.tokenize(text)) {
      const own = HAN.test(w.surface_form) || KANA.test(w.surface_form), sounds = w.pronunciation && w.pronunciation !== "*" ? w.pronunciation : w.reading && w.reading !== "*" ? w.reading : w.surface_form;
      const is = own ? latin(sounds) : w.surface_form;
      // the end of a verb is no word of its own
      if (own && said.length && (w.pos === "助動詞" || w.pos_detail_1 === "接続助詞" || w.pos_detail_1 === "接尾")) said[said.length - 1] += is; else said.push(is);
    }
    return said.join(" ").replace(/\s+/g, " ").replace(/ (?=[,.!?、。！？)])/g, "").trim();
  };
}

/** Gives what reads names with the dictionaries. */
export async function reader(): Promise<(names: string[]) => string> {
  const words = await dictionary();
  const read = (name: string): string[] => {
    if (!HAN.test(name) && !KANA.test(name)) return [];
    const parts = words.tokenize(name.normalize("NFKC"));
    // folded word by word as well: the end of one word and the start of the next are not one long sound
    const said = (how: "reading" | "pronunciation") => {
      const sounds = parts.map((p) => latin(p[how] && p[how] !== "*" ? p[how]! : HAN.test(p.surface_form) ? "" : p.surface_form));
      return [fold(sounds.join("")), sounds.map(fold).join("")];
    };
    if (!HAN.test(name)) return [...said("reading"), ...said("pronunciation")];
    const chinese = name.replaceAll("の", "的"), options = { toneType: "none", type: "array", v: true } as const;       // as Chinese readers say it
    return [...said("reading"), ...said("pronunciation"), fold(pinyin(chinese, options).join("")),
      fold(pinyin(chinese, { ...options, pattern: "first", nonZh: "removed" }).join(" ").replace(/\s/g, ""))];
  };
  return (names) => [...new Set(names.flatMap(read).filter(Boolean))].join(" ");
}
