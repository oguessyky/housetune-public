"use client";
import { useEffect, useMemo, useRef } from "react";
import { captions } from "../lib/caption.ts";
import type { Line } from "../lib/lrc.ts";
import { singing } from "../lib/singing.ts";
import { Dots } from "./Dots.tsx";
import { useNow } from "./Words.tsx";

/** A subtitle at the bottom, over a thin line with a star in its orbit. The line fills in as it is sung. */
export function Caption({ lines, heard, translate }: { lines: Line[]; heard: () => number; translate: boolean }) {
  const all = useMemo(() => captions(lines, translate), [lines, translate]), now = useNow(all, heard, 0.2), box = useRef<HTMLParagraphElement>(null);
  const first = all.findIndex((l) => l.text || l.until), at = now < 0 ? first : now, line = all[at], following = all[at + 1]?.time;
  const parts = useMemo(() => (line?.text ? singing(line.text, line.time, following ?? line.time + 8, line.words) : []), [line, following]);
  useEffect(() => {
    let request = 0;
    const draw = () => {
      const time = heard() + 0.05;
      parts.forEach((p, i) => (box.current?.children[i] as HTMLElement | undefined)?.style.setProperty("--sung", String(Math.min(1, Math.max(0, (time - p.from) / (p.to - p.from))))));
      request = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(request);
  }, [parts, heard, line]);
  if (!line) return null;
  return (
    <div className="caption" role="region" aria-label="Lyrics">
      <p key={at} ref={box} className="said" aria-label={line.text || undefined}>
        {line.gone ? <Dots gone={line.gone} heard={heard} /> : parts.map((p, i) => <span key={i} data-text={p.text}>{p.text}</span>)}
      </p>
      <svg className="orbit" viewBox="0 0 240 24" aria-hidden="true">
        <path className="thread" d="M0 12Q50 11.200 100 11.600V12.400Q50 12.800 0 12zM240 12Q190 11.200 140 11.600V12.400Q190 12.800 240 12z" />
        <ellipse cx="120" cy="12" rx="17" ry="5.500" transform="rotate(-14 120 12)" />
        <path d="M120 3Q120.800 11.200 129 12 120.800 12.800 120 21 119.200 12.800 111 12 119.200 11.200 120 3zM92 8.500Q92.300 11.700 95.500 12 92.300 12.300 92 15.500 91.700 12.300 88.500 12 91.700 11.700 92 8.500zM148 8.500Q148.300 11.700 151.500 12 148.300 12.300 148 15.500 147.700 12.300 144.500 12 147.700 11.700 148 8.500z" />
      </svg>
      {line.second && <p key={`under ${at}`} className="under" data-next={!line.translated}>{line.second}</p>}
    </div>
  );
}
