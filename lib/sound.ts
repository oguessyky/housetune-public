import { HEARD } from "./beat.ts";
import { nudge, type Mix } from "./company.ts";

export type Sound = { context: AudioContext; analyser: AnalyserNode; loudness: (to: number) => void; mix: (to: Mix) => void; company: Company };
/** A song's two parts, played beside it. `follow` keeps them where the song is, and says whether both are to be heard. */
export type Company = { bring: (song: string | null) => void; follow: () => boolean };

/** The way from the player to the speakers. Made at the first press: a browser gives no sound before one. */
export function makeSound(el: HTMLMediaElement, loud: number, first: Mix): Sound {
  const context = new AudioContext(), analyser = context.createAnalyser(), out = context.createGain(), whole = context.createGain(), without = context.createGain(), band = context.createGain(), voice = context.createGain();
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
    return { name, player };
  });
  let beside: string | null = null;
  const company: Company = {
    bring: (song) => {
      if (song === beside) return;
      beside = song;
      for (const { name, player } of parts) {
        player.pause();
        if (song) { player.src = `/api/songs/${song}/${name}`; player.currentTime = el.currentTime; } else { player.removeAttribute("src"); player.load(); }
      }
    },
    follow: () => {
      if (!beside) return false;
      const going = !el.paused && !el.seeking && el.readyState >= 3;
      let there = true;
      for (const { player } of parts) {
        if (player.error || player.readyState < 1) { there = false; continue; }
        const { rate, to } = nudge(el.currentTime, player.currentTime);
        if (to !== undefined && !player.seeking) player.currentTime = to;
        if (player.playbackRate !== rate) player.playbackRate = rate;
        if (going && player.paused) player.play().catch(() => { /* asked again at the next look */ });
        if (!going && !player.paused) player.pause();
        if (player.seeking || player.readyState < 3 || (going && player.paused)) there = false;
      }
      return there;
    },
  };

  const ease = (gain: AudioParam, to: number) => gain.setTargetAtTime(to, context.currentTime, 0.04);      // no click
  return { context, analyser, company, loudness: (to) => ease(out.gain, to),
    mix: (to) => { ease(whole.gain, to.whole); ease(without.gain, to.shared); ease(band.gain, to.band); ease(voice.gain, to.voice); } };
}
