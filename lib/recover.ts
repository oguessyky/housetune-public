import { waitFor } from "./paging.ts";

const wait = (turn: number) => new Promise<void>((r) => setTimeout(r, waitFor(turn)));
/** After a fault: asks until Housetune answers, and gives how often it did not. Null when something else is wanted meanwhile. */
export async function untilThere(there: () => Promise<boolean>, wanted: () => boolean, rest: (turn: number) => Promise<void> = wait): Promise<number | null> {
  for (let missed = 0; ; missed++) {
    const is = await there();
    if (!wanted()) return null;
    if (is) return missed;
    await rest(missed + 1);
    if (!wanted()) return null;
  }
}
