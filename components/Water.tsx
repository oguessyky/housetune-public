"use client";
import { useEffect, useRef } from "react";
import { BeatFinder, frameTime } from "../lib/beat.ts";
import { Fluid } from "../lib/fluid.ts";
import { SILENT, follow, type Sound, type Three } from "../lib/follow.ts";
import type { Rhythm } from "../lib/rhythm.ts";
import type { Hues, ThemeName, Tone } from "../lib/theme.ts";
import { FINGERS } from "../lib/touch.ts";

type Props = { hues: Hues; theme: ThemeName; tone: Tone; playing: boolean; analyser: () => AnalyserNode | null;
  rhythm: Rhythm | null; heard: () => number; onUnsupported: () => void };

/** The fluid behind the lyrics. It rests, and uses nothing, a little after the music stops. */
export function Water({ hues, theme, tone, playing, analyser, rhythm, heard, onUnsupported }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef({ hues, theme, tone, playing, analyser, heard, onUnsupported, known: null as ReturnType<typeof follow> | null, wake: () => {} });
  useEffect(() => { live.current.known = rhythm && follow(rhythm); }, [rhythm]);
  const fluid = useRef<Fluid | null>(null);

  useEffect(() => {
    Object.assign(live.current, { hues, theme, tone, playing, analyser, heard, onUnsupported });
    fluid.current?.setLook(hues, theme === "dark", tone);
    live.current.wake();
  }, [hues, theme, tone, playing, analyser, heard, onUnsupported]);

  useEffect(() => {
    const el = canvas.current!;
    const small = matchMedia(FINGERS).matches, least = small ? 24 : 12;      // ms: 60 to 80 pictures a second are plenty, and on a phone, where they cost the most, 30 to 40
    let water: Fluid;
    try {
      water = new Fluid(el, (navigator.hardwareConcurrency ?? 8) <= 4 || small, live.current.hues, live.current.theme === "dark");
    } catch (e) {
      console.warn("no fluid effect:", e);
      live.current.onUnsupported();
      return;
    }
    fluid.current = water;
    water.setLook(live.current.hues, live.current.theme === "dark", live.current.tone);
    const finder = new BeatFinder(), bands = new Uint8Array(1024);
    let request = 0, waits: ReturnType<typeof setTimeout>, last = 0, rest = 4, slow = 0, lead = 0;

    const frame = (now: number) => {
      if (now > last && now - last < least) { request = requestAnimationFrame(frame); return; }
      const real = (now - last) / 1000, dt = frameTime(now, last);
      last = now;
      let sound: Sound = SILENT;
      const { known, playing: on } = live.current, source = on && !known ? live.current.analyser() : null;
      if (on && known) sound = known.at(live.current.heard());
      else if (source) {             // not learned yet: its beats are found while it is heard
        source.getByteFrequencyData(bands);
        const { beat, strength, level } = finder.push(bands.subarray(1, 8), now / 1000);     // about 20 to 160 Hz
        if (beat) lead = (lead + 1) % 3;
        sound = { beat, strength, bar: true, part: false, levels: [level, level, level],
          hits: [0, 1, 2].map((i) => (beat ? (0.55 + 0.45 * strength) * (i === lead ? 1 : 0.4) : 0)) as Three };
      }
      try {
        water.frame(dt, sound);
      } catch (e) {                  // the still background is better than a black one
        console.error("the fluid effect stopped:", e);
        live.current.onUnsupported();
        return;
      }
      // a device that cannot keep up gets the lighter version, once
      slow = real > 1 / 38 && real < 0.5 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 90 && !water.light) { water.setLight(true); slow = 0; }
      rest = live.current.playing ? 4 : rest - dt;
      // a picture is asked for a little before it is due, so a fast screen is not kept awake for all of its own
      request = rest > 0 ? 1 : 0;
      if (request) waits = setTimeout(() => { request = requestAnimationFrame(frame); }, least - 6);
    };
    const wake = () => {
      rest = 4;
      if (!request) { last = performance.now(); request = requestAnimationFrame(frame); }
    };
    live.current.wake = wake;

    const size = new ResizeObserver(() => { water.resize(el.clientWidth, el.clientHeight); wake(); });
    size.observe(el);
    const lost = (e: Event) => { e.preventDefault(); live.current.onUnsupported(); };
    el.addEventListener("webglcontextlost", lost);
    return () => {
      clearTimeout(waits); cancelAnimationFrame(request);
      size.disconnect();
      el.removeEventListener("webglcontextlost", lost);
      live.current.wake = () => {};
      fluid.current = null;
      water.dispose();
    };
  }, []);

  return <canvas ref={canvas} className="water" aria-hidden="true" />;
}
