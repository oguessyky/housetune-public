/** The songs that are ticked, after a press on one. `from`: the last one that was pressed, when Shift is held: all between them are ticked then. */
export function ticked<S extends { id: string }>(list: S[], song: S, shown: S[], from: string | null): S[] {
  const at = shown.findIndex((s) => s.id === song.id), last = from === null ? -1 : shown.findIndex((s) => s.id === from);
  if (at >= 0 && last >= 0) return [...list, ...shown.slice(Math.min(at, last), Math.max(at, last) + 1).filter((s) => !list.some((l) => l.id === s.id))];
  return list.some((s) => s.id === song.id) ? list.filter((s) => s.id !== song.id) : [...list, song];
}
