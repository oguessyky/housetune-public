// A phone takes the sound away from a page that is left alone, and the browser may still say that it is on (D127).

type Way = Pick<AudioContext, "state" | "currentTime"> & { resume: () => Promise<void>; suspend: () => Promise<void> };
const rest = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Wakes the way to the speakers, and says whether sound can come out of it: its clock has to move, whatever it says of itself.
 * "locked": the browser waits for a press. "dead": it does not come back, and a new one is needed. `before`: it was there before this press.
 */
export async function woken(way: Way, before: boolean, most = 800, look = 20): Promise<"on" | "locked" | "dead"> {
  const known = before && (way.currentTime > 0 || way.state === "running");
  // a browser may never answer
  const ask = (what: "resume" | "suspend") => Promise.race([way[what]().catch(() => { /* its clock tells */ }), rest(most / 2)]);
  const moves = async () => {
    const at = way.currentTime, until = Date.now() + most;
    while (Date.now() < until) { if (way.state === "running" && way.currentTime > at) return true; await rest(look); }
    return false;
  };
  await ask("resume");
  if (!known) return way.state === "running" ? "on" : "locked";
  if (await moves()) return "on";
  await ask("suspend"); await ask("resume");
  return await moves() ? "on" : "dead";
}
