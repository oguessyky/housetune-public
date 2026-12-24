"use client";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { EASE, GLIDE } from "../lib/glide.ts";
import type { Line } from "../lib/lrc.ts";
import { turnsOf, turnsShown } from "../lib/voices.ts";
import { Dots } from "./Dots.tsx";
import { calm } from "./kept.ts";
import { useNow } from "./Words.tsx";

/** One line at a time, filled in as it is sung, with the next one under it. Two people have a line each. */
export function Karaoke({ lines, heard }: { lines: Line[]; heard: () => number }) {
  const turns = useMemo(() => turnsOf(lines), [lines]), now = useNow(turns, heard), box = useRef<HTMLDivElement>(null);
  const places = useRef(new Map<string, { x: number; y: number; size: number }>());
  const { at, shown } = useMemo(() => {
    const shown = turnsShown(turns, now).map(({ i, is }) => ({ i, is, ...turns[i] })), at = shown.find((s) => s.is === "now")?.i ?? -1;
    return { at, shown };
  }, [turns, now]);

  // the next line rises and grows into the one that is sung, instead of being swapped for it
  useLayoutEffect(() => {
    const fresh: typeof places.current = new Map();
    for (const el of box.current?.querySelectorAll<HTMLElement>("[data-line]") ?? []) {
      const to = { x: el.offsetLeft, y: el.offsetTop, size: parseFloat(getComputedStyle(el).fontSize) }, was = places.current.get(el.dataset.line!);
      fresh.set(el.dataset.line!, to);
      if (calm()) continue;
      if (was && (was.y !== to.y || was.size !== to.size)) el.animate({ transform: [`translate(${was.x - to.x}px, ${was.y - to.y}px) scale(${was.size / to.size})`, "none"] }, { duration: GLIDE, easing: EASE });
      else if (!was) el.animate({ opacity: [0, el.dataset.is === "past" ? 0 : 1], transform: ["translateY(0.6em)", "none"] }, { duration: GLIDE, easing: EASE });
    }
    places.current = fresh;
  }, [shown]);

  useEffect(() => {
    let request = 0;
    const parts = turns[at]?.rows.flatMap((r) => r.parts) ?? [];
    const draw = () => {
      const time = heard() + 0.05, words = box.current?.querySelectorAll<HTMLElement>('[data-is="now"] [data-text]');
      parts.forEach((p, i) => words?.[i]?.style.setProperty("--sung", String(Math.min(1, Math.max(0, (time - p.from) / (p.to - p.from))))));
      request = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(request);
  }, [turns, at, heard]);

  return (
    <div className="karaoke" role="region" aria-label="Karaoke lyrics">
      <div className="singing" ref={box}>
        {shown.map(({ i, is, gone, rows }) => <div key={i} data-line={i} data-is={is} className="sing" aria-hidden={is === "past"}>
          {gone ? <Dots gone={gone} heard={heard} /> : rows.map(({ voice, parts }) => <p key={voice} data-voice={voice}>{parts.map((p, n) => <span key={n} data-text={p.text}>{p.text}</span>)}</p>)}
        </div>)}
        {at < 0 && <p className="sing arrive">The end</p>}
      </div>
    </div>
  );
}
