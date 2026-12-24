// How a party's code looks (D87). The pages use this too.

/** Without letters and numbers that look alike from a sofa. */
export const SIGNS = "23456789ABCDEFGHJKMNPRSTUVWXYZ", LONG = 6;
/** A code as somebody types it, or null. */
export function codeIn(text: unknown): string | null {
  const code = typeof text === "string" ? text.toUpperCase().replace(/[\s-]/g, "") : "";
  return code.length === LONG && [...code].every((c) => SIGNS.includes(c)) ? code : null;
}
