import { HEARD } from "./beat.ts";
import type { Mix } from "./company.ts";
import { aheadIn } from "./steady.ts";

// how many looks agree on where a part is, and how far off it may be when it joins the song, and later (seconds)
const LOOKS = 3, CLOSE = 0.03, AWAY = 0.08, agreed = (all: number[]) => [...all].sort((a, b) => a - b)[all.length >> 1];

export type Sound = { context: AudioContext; analyser: AnalyserNode; loudness: (to: number) => void; mix: (to: Mix) => void; company: Company; end: () => void };
/** A song's two parts, played beside it. `follow` keeps them where the song is, and says whether both are to be heard. */
export type Company = { bring: (song: string | null) => void; follow: () => boolean };

/** How much sound is ready at once. A phone that draws the words and the water is late with the next bit now and then, which is heard as crackling: it gets more ahead (D162). What is shown waits for it, by `outputLatency`. */
export const hintFor = (phone: boolean): AudioContextLatencyCategory => (phone ? "playback" : "interactive");

/** The way from the player to the speakers. Made at the first press: a browser gives no sound before one. */
export function makeSound(el: HTMLMediaElement, loud: number, first: Mix): Sound {
  const context = new AudioContext({ latencyHint: hintFor(!!globalThis.matchMedia?.("(pointer: coarse)").matches) }), analyser = context.createAnalyser(), out = context.createGain(), whole = context.createGain(), without = context.createGain(), band = context.createGain(), voice = context.createGain();
  analyser.fftSize = 2048; analyser.smoothingTimeConstant = 0.5;
  analyser.minDecibels = HEARD.low; analyser.maxDecibels = HEARD.high;
  out.gain.value = loud; whole.gain.value = first.whole; without.gain.value = first.shared; band.gain.value = first.band; voice.gain.value = first.voice;
  // loudness comes last, so the effect is the same however quietly it is played
  context.createMediaElementSource(el).connect(analyser).connect(whole).connect(out).connect(context.destination);

  // A singer is nearly always the same on both sides. One side less the other leaves what is not, and
  // the bass, which is also in the middle, is put back. Both ears get the same, so one speaker is enough.
  const sides = context.createChannelSplitter(2), left = context.createGain(), right = context.createGain();
  const middle = context.createGain(), bass = context.createBiquadFilter();
  left.gain.value = 0.75; right.gain.value = -0.75;
  middle.channelCount = 1; middle.channelCountMode = "explicit";
  bass.type = "lowpass"; bass.frequency.value = 130;
  analyser.connect(sides);
  sides.connect(left, 0).connect(without); sides.connect(right, 1).connect(without);
  analyser.connect(middle).connect(bass).connect(without).connect(out);

  // the parts are players of their own, heard in place of the song, which goes on unheard and keeps the time
  const parts = [["band", band], ["voice", voice]].map(([name, gain]) => {
    const player = new Audio();
    player.preload = "auto";
    context.createMediaElementSource(player).connect(gain as GainNode).connect(out);
    return { name, player, lead: 0, offs: [] as number[] };
  });
  let beside: string | null = null, heard = false;
  const company: Company = {
    bring: (song) => {
      if (song === beside) return;
      beside = song; heard = false;
      for (const { name, player } of parts) {
        player.pause();
        if (song) { player.src = `/api/songs/${song}/${name}`; player.currentTime = el.currentTime; } else { player.removeAttribute("src"); player.load(); }
      }
    },
    follow: () => {
      const going = !el.paused && !el.seeking && el.readyState >= 3;
      if (!beside || !going) { for (const { player, offs } of parts) { offs.length = 0; if (!player.paused) player.pause(); } return heard = false; }
      let there = true;
      for (const part of parts) {
        const { player, offs } = part;
        if (player.error || player.readyState < 1) { there = false; continue; }
        if (player.paused) { player.play().catch(() => { /* asked again at the next look */ }); offs.length = 0; there = false; continue; }
        if (player.seeking || player.readyState < 3) { offs.length = 0; there = false; continue; }
        // a browser tells where a player is in steps, in Firefox of 0.04 s: only what several looks agree on is so
        offs.push(player.currentTime - el.currentTime); if (offs.length > LOOKS) offs.shift();
        const off = agreed(offs);
        if (offs.length < LOOKS) { if (!heard) there = false; continue; }
        // all of them are played by one clock, so once in step they stay so, and their speed is never touched
        if (Math.abs(off) > (heard ? AWAY : CLOSE)) {
          part.lead = Math.abs(off) < 0.3 ? Math.max(0, Math.min(0.3, part.lead - off)) : part.lead;
          player.currentTime = el.currentTime + part.lead; offs.length = 0; there = false;
        } else if (!heard && aheadIn(player) < Math.min(2, player.duration - player.currentTime - 0.1)) there = false;
      }
      return heard = there;
    },
  };

  const ease = (gain: AudioParam, to: number) => gain.setTargetAtTime(to, context.currentTime, 0.04);      // no click
  const end = () => { company.bring(null); void context.close().catch(() => { /* it is gone already */ }); };
  return { context, analyser, company, end, loudness: (to) => ease(out.gain, to),
    mix: (to) => { ease(whole.gain, to.whole); ease(without.gain, to.shared); ease(band.gain, to.band); ease(voice.gain, to.voice); } };
}
