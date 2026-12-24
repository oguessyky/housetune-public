/** Where the focus is: `byKeys` when it came there with Tab and not with a click. */
export type Focus = { tag: string; type?: string; byKeys: boolean };

/** Whether Space plays and pauses there. It does nearly everywhere, but not where it types or chooses. */
export function pauses({ tag, type, byKeys }: Focus): boolean {
  if (tag === "INPUT") return type === "range";
  if (tag === "TEXTAREA" || tag === "SELECT") return false;
  return !(tag === "BUTTON" && byKeys);
}
export const focusOf = (el: HTMLElement): Focus => {
  const on = el.closest<HTMLElement>("input, textarea, select, button") ?? el;
  return { tag: on.tagName, type: (on as HTMLInputElement).type, byKeys: on.matches(":focus-visible") };
};
