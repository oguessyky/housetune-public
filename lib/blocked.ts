import { inSimple } from "./simple.ts";

// Singers and songs that nobody can ask for (D174). No server parts in here.

export type Block = { kind: "singer" | "song"; name: string };
const LONGEST = 100;
const DENSE = "\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Hangul}ー", dense = new RegExp(`[${DENSE}]`, "u"), runs = new RegExp(`[${DENSE}]+`, "gu");
/** The words of a text, however they are written; what has no spaces between its words is a word by itself. */
const wordsOf = (text: string) => inSimple(text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").normalize("NFKC").toLowerCase()).replace(/['’]/g, "").replace(runs, " $& ").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
/** The parts of what somebody asks for: a song and a singer are told apart by a line, a bracket, a quote or a "by". */
const partsOf = (text: string) => text.split(/\s[-–—~|·]+\s|[–—|/\\,，、;；:：()（）[\]【】"“”「」『』《》〈〉]|\s+by\s+/iu);

export function blockIn(body: unknown): Block | null {
  const { kind, name } = (body && typeof body === "object" ? body : {}) as { kind?: unknown; name?: unknown };
  if ((kind !== "singer" && kind !== "song") || typeof name !== "string") return null;
  const is = name.replace(/[\s\p{Cc}]+/gu, " ").trim();
  return is.length <= LONGEST && wordsOf(is).length ? { kind, name: is } : null;
}

const row = (words: string[]) => ` ${words.join(" ")} `;
function has(text: string, { kind, name }: Block): boolean {
  const all = wordsOf(text), its = wordsOf(name), signs = its.join("");
  if (dense.test(signs)) {      // a short name may be a part of another word there: then it has to stand by itself
    const long = signs.length >= (kind === "singer" ? 2 : 4);
    return long ? all.join("").includes(signs) : row(all).includes(row(its));
  }
  const at = row(all), is = row(its);
  if (kind === "singer" || its.length > 2) return at.includes(is);
  if (partsOf(text).some((p) => row(wordsOf(p)) === is)) return true;
  // "a song and its singer" is often written without anything between them; one word alone could be of any other song
  return its.length === 2 && (at.startsWith(is) || at.endsWith(is));
}
/** Which of the blocked ones somebody asks for, or null. */
export const blockedBy = (text: string, blocks: Block[]): Block | null => blocks.find((b) => has(text, b)) ?? null;
