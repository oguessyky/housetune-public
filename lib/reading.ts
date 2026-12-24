/** How long the lyrics stay where somebody scrolled them to, before they go back to the song. */
export const BACK_AFTER = 5000;

/** Whether somebody is reading elsewhere in the lyrics. The times are in milliseconds. */
export class Reading {
  #until = 0;
  /** A finger, the wheel, a key or the scrollbar. */
  touched(now: number) { this.#until = now + BACK_AFTER; }
  /** The lyrics moved: by somebody only when they were being touched, or still roll from that. */
  rolled(now: number) { if (now < this.#until) this.touched(now); }
  over() { this.#until = 0; }
  left(now: number): number { return Math.max(0, this.#until - now); }
}
