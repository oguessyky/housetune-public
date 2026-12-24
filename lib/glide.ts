/** How long a line takes to its new place, in milliseconds. */
export const GLIDE = 850;
export const EASE = "cubic-bezier(0.32, 0.08, 0.16, 1)";
/** The line being sung leads, and each one after it follows a little later, so the column moves like cloth and not like a board. */
export const wait = (steps: number) => Math.min(5, Math.max(0, steps + 1)) * 55;
