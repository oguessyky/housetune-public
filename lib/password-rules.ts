// What a new password has to be (D104). The page shows it while someone types, and the server checks the same. Nothing here is asked of
// one that was chosen before: whoever has it still signs in with it.

const LEAST = 10, MOST = 64;
/** What is tried first. Numbers and signs around it, or in the place of its letters, do not make it better. */
const FIRST = "password|passwort|passwd|pass|qwerty|qwertz|azerty|qazwsx|letmein|iloveyou|welcome|willkommen|admin|administrator|login|master|dragon|monkey|football|baseball|sunshine|princess|superman|batman|starwars|shadow|michael|hello|secret|changeme|default|music|housetune|guest|user|root|test|abc|trustno";
const COMMON = new RegExp(`^(?:${FIRST})+$`), ROWS = ["abcdefghijklmnopqrstuvwxyz", "qwertyuiop", "asdfghjkl", "zxcvbnm", "01234567890"].flatMap((r) => [r, [...r].toReversed().join("")]);
const FOR = { "@": "a", "4": "a", "3": "e", "1": "i", "!": "i", "0": "o", "5": "s", $: "s", "7": "t" } as Record<string, string>;
const inRow = (text: string) => text.length > 3 && ROWS.some((r) => r.includes(text));

function easy(password: string, name: string): boolean {
  const text = password.normalize("NFKC").toLowerCase(), core = text.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, ""), plain = [...core].map((c) => FOR[c] ?? c).join("").replace(/[^\p{L}\p{N}]/gu, "");
  if (new Set(text).size < 5 || /^(.{1,5})\1+$/u.test(text) || COMMON.test(plain) || inRow(plain)) return true;
  if (text.split(/[^\p{L}\p{N}]+|(?<=\p{N})(?=\p{L})|(?<=\p{L})(?=\p{N})/u).every((part) => part.length < 3 || inRow(part) || COMMON.test(part))) return true;
  return [name.normalize("NFKC").trim().toLowerCase(), "housetune"].some((own) => own.length > 2 && text.includes(own) && text.replaceAll(own, "").length < 8);
}

export type Rule = { says: string; met: boolean; else: string };
export function rulesFor(password: string, name: string): Rule[] {
  const size = [...password].length, any = size > 0;
  return [
    { says: `${LEAST} to ${MOST} characters`, met: size >= LEAST && size <= MOST, else: size > MOST ? `Use at most ${MOST} characters.` : `Use at least ${LEAST} characters.` },
    { says: "No spaces", met: any && !/[\s\p{Z}\p{Cc}\p{Cf}]/u.test(password), else: "Leave out the spaces. A dash between words is fine." },
    { says: "A letter, and a number or a sign", met: /\p{L}/u.test(password) && /[^\p{L}\p{M}\s\p{Z}\p{Cc}\p{Cf}]/u.test(password), else: "Use a letter, and a number or a sign." },
    { says: "Not easy to guess", met: size >= LEAST && !easy(password, name), else: "That one is easy to guess. Try a few words with dashes between them." },
  ];
}
/** The first thing that is wrong with a new password; null when it will do. */
export function passwordProblem(password: unknown, name: string): string | null {
  if (typeof password !== "string") return `Use at least ${LEAST} characters.`;
  const rules = rulesFor(password.slice(0, 400), name);
  return (password && !rules[1].met ? rules[1] : rules.find((r) => !r.met))?.else ?? null;
}
