/** One byte range of a file. Null: send all of it. "bad": the range is not in the file. */
export function parseRange(header: string | null, size: number): { start: number; end: number } | "bad" | null {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header?.trim() ?? "");
  if (!m || (!m[1] && !m[2])) return null;
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  return start >= size || end < start ? "bad" : { start, end };
}

/** Says which version of a file it is. */
export const tagOf = (size: number, changed: number) => `"${size.toString(36)}-${Math.trunc(changed).toString(36)}"`;

/** What the browser has already: `same` when it is this version, `ranged` when a part of it would fit to what it has. */
export function fresh(headers: Headers, tag: string): { same: boolean; ranged: boolean } {
  const has = headers.get("if-none-match")?.split(/,\s*/).map((t) => t.replace(/^W\//, "")), part = headers.get("if-range");
  return { same: !!has?.includes(tag), ranged: !part || part === tag };
}
