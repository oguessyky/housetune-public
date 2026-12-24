// Lists come a page at a time, so the first of it is there at once on a poor connection too. A page names the last thing
// on it, and the next one is what follows that: nothing is left out when something is added meanwhile.

export const PAGE = 40, MOST = 200;
/** How much was asked for: a page, or as much as is shown already. */
export const manyIn = (asked: string | null) => { const n = Math.floor(Number(asked)); return n > 0 ? Math.min(MOST, n) : PAGE; };

/** What is searched for, no longer than anyone types. */
export const searchIn = (asked: string | null) => (asked ?? "").replaceAll("\u0000", "").slice(0, 200);

/** One more row than wanted was asked for: it tells whether there is more. */
export const cut = <T,>(rows: T[], many: number, name: (row: T) => string): { rows: T[]; next: string | null } =>
  ({ rows: rows.slice(0, many), next: rows.length > many ? name(rows[many - 1]) : null });

export function joined<T>(shown: T[], more: T[], name: (row: T) => string): T[] {
  const there = new Set(shown.map(name));
  return [...shown, ...more.filter((m) => !there.has(name(m)))];
}

/** How long until a page that did not come is asked for again, in thousandths of a second. */
export const waitFor = (turn: number) => Math.min(15_000, 1000 * 2 ** (turn - 1));

export function withSearch(at: string, asked: Record<string, string | number | null | undefined>): string {
  const search = new URLSearchParams(Object.entries(asked).flatMap(([k, v]) => (v === null || v === undefined || v === "" ? [] : [[k, String(v)]])));
  return search.size ? `${at}?${search}` : at;
}
