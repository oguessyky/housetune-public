import path from "node:path";
import kuromoji from "kuromoji";
import { pinyin } from "pinyin-pro";
import { fold, latin } from "./sounds.ts";


const HAN = /\p{Script=Han}/u, KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;

/** Opens the dictionaries, which takes a second and much memory, and gives what reads names with them. */
export async function reader(): Promise<(names: string[]) => string> {
  const dicPath = path.join(import.meta.dirname, "..", "node_modules", "kuromoji", "dict");
  const words = await new Promise<kuromoji.Tokenizer<kuromoji.IpadicFeatures>>((done, fail) =>
    kuromoji.builder({ dicPath }).build((e, t) => (e ? fail(e) : done(t))));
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
