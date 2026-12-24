const MEMORY = 1.5;          // seconds of the song a beat is compared with
const SHORTEST_GAP = 0.24;   // seconds: 250 beats a minute
const LEAST = 18;            // a rise smaller than this is never called a strong beat

/** The loudness, in dB, that the 0 to 255 of `push` stands for. A browser's own range ends at -30,
 *  and the low notes of loud songs are over that much of the time, where a beat cannot be seen. */
export const HEARD = { low: -60, high: -8 };

/** Finds beats as the song plays, from how suddenly its low notes get louder. */
export class BeatFinder {
  private past: { time: number; level: number }[] = [];
  private lastLevel = 0;
  private lastBeat = -Infinity;
  private usual = 0;         // how far this song's strong beats stand out

  /** `low`: the analyser's lowest bands, 0 to 255. `strength` and `level` are 0 to 1. */
  push(low: Uint8Array, time: number): { beat: boolean; strength: number; level: number } {
    let sum = 0;
    for (const v of low) sum += v;
    const level = low.length ? sum / low.length : 0;
    if (this.past.length && time < this.past[this.past.length - 1].time) this.reset();   // sought back

    while (this.past.length && this.past[0].time < time - MEMORY) this.past.shift();
    const mean = this.past.reduce((s, p) => s + p.level, 0) / (this.past.length || 1);
    const spread = Math.sqrt(this.past.reduce((s, p) => s + (p.level - mean) ** 2, 0) / (this.past.length || 1));
    const rise = level - this.lastLevel;
    const beat = this.past.length > 10 && time - this.lastBeat >= SHORTEST_GAP
      && rise > Math.max(4, spread * 0.35) && level > mean + Math.max(5, spread * 0.6);

    this.past.push({ time, level });
    this.lastLevel = level;
    let strength = 0;
    if (beat) {
      const over = level - mean;
      this.lastBeat = time;
      this.usual = Math.max(over, LEAST, this.usual * 0.94 + over * 0.06);   // a quiet part gets its own scale in time
      strength = Math.min(1, over / this.usual);
    }
    return { beat, strength, level: level / 255 };
  }

  reset() { this.past = []; this.lastLevel = 0; this.lastBeat = -Infinity; this.usual = 0; }
}

/** Seconds since the last frame: never negative, and never a leap after a pause. */
export const frameTime = (now: number, last: number) => Math.min(Math.max(0, now - last) / 1000, 1 / 30);
