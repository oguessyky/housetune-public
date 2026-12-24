import { kindOf } from "./formats.ts";

/** Cuts a name to so many bytes, which is what a disk counts, never through the middle of a letter. */
export function shorten(name: string, bytes: number): string {
  let used = 0, out = "";
  for (const letter of name) {
    used += Buffer.byteLength(letter);
    if (used > bytes) break;
    out += letter;
  }
  return out;
}

/** A name an uploaded song may be saved under, or null when it is not a song. */
export function safeName(name: string): string | null {
  const last = name.split(/[\\/]/).pop() ?? "";
  // the extension must be there before leading dots go, so ".mp3" is not a song called "mp3"
  const clean = last.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "_").replace(/^[.\s]+/, "").replace(/[.\s]+$/, "");
  if (!kindOf(clean)) return null;
  const dot = clean.lastIndexOf(".");
  let base = clean.slice(0, dot);
  if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(base)) base = `_${base}`;
  return shorten(base, 150) + clean.slice(dot);
}
