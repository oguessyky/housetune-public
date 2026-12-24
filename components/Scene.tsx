"use client";
import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { Line } from "../lib/lrc.ts";
import { SPOTS, heldWord, lightOf, quietSpot, type Picture } from "../lib/scene.ts";
import { singing } from "../lib/singing.ts";
import { Dots } from "./Dots.tsx";
import { useNow } from "./Words.tsx";

export type Source = HTMLVideoElement | HTMLImageElement | null;
type Shot = { line: number; spot: number; hue: number | null };
const WIDE = 64, HIGH = 36, LINGER = 3;

/** The part of the picture that is seen, made small enough to look at in no time. */
function look(from: Source, canvas: HTMLCanvasElement, box: HTMLElement): Picture | null {
  if (!from) return null;
  const [w, h] = from instanceof HTMLVideoElement ? [from.videoWidth, from.videoHeight] : [from.naturalWidth, from.naturalHeight];
  if (!w || !h || !box.clientHeight) return null;
  const shape = box.clientWidth / box.clientHeight, cut = w / h > shape ? { w: h * shape, h } : { w, h: w / shape };
  canvas.width = WIDE; canvas.height = HIGH;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  try {
    context.drawImage(from, (w - cut.w) / 2, (h - cut.h) / 2, cut.w, cut.h, 0, 0, WIDE, HIGH);
    return context.getImageData(0, 0, WIDE, HIGH);
  } catch { return null; }
}
/** How much room a line takes: letters without spaces between are twice as wide. */
const weight = (text: string) => [...text].reduce((n, c) => n + (c > "\u2e80" ? 2 : 1), 0);

/** One line at a time, standing in the picture where it is calm, in the light of that place. Its words arrive as they are sung. */
export function Scene({ lines, heard, source }: { lines: Line[]; heard: () => number; source: () => Source }) {
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), now = useNow(lines, heard, 0.55);      // the last line has left before the first word of this one
  const [shots, setShots] = useState<Shot[]>([]);
  useEffect(() => {
    canvas.current ??= document.createElement("canvas");
    const picture = lines[now]?.text || lines[now]?.until ? look(source(), canvas.current, box.current!) : null;
    setShots((before) => {
      const last = before.at(-1);
      if (last?.line === now) return before;
      // without a picture there is nothing to stand clear of: it moves on every fourth line, for the look of it
      const spot = picture ? quietSpot(picture, last?.spot ?? null) : Math.floor(Math.max(0, now) / 4) % SPOTS.length;
      return [...(last ? [last] : []), { line: now, spot, hue: picture && lightOf(picture, spot) }];
    });
  }, [lines, now, source]);
  return (
    <div className="scenes" ref={box} role="region" aria-label="Lyrics">
      {shots.map((s, i) => lines[s.line]?.text ? <Shown key={s.line} shot={s} line={lines[s.line]} next={lines[s.line + 1]?.time} gone={i < shots.length - 1} heard={heard} /> : lines[s.line]?.until && i === shots.length - 1 ? <Shown key={s.line} shot={s} line={lines[s.line]} gone={false} heard={heard} /> : null)}
    </div>
  );
}

function Shown({ shot, line, next, gone, heard }: { shot: Shot; line: Line; next?: number; gone: boolean; heard: () => number }) {
  const box = useRef<HTMLParagraphElement>(null);
  const parts = useMemo(() => singing(line.text, line.time, next ?? line.time + 8, line.words), [line, next]), held = useMemo(() => heldWord(parts), [parts]);
  useEffect(() => {
    if (gone || line.until) return;
    let request = 0;
    const draw = () => {
      const time = heard() + 0.12, el = box.current;
      if (el) {
        parts.forEach((p, i) => { (el.children[i] as HTMLElement).dataset.here = String(time >= p.from); });
        el.dataset.over = String(time > parts.at(-1)!.to + LINGER);
      }
      request = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(request);
  }, [parts, heard, gone, line]);
  const { x, y, w, h } = SPOTS[shot.spot], percent = (v: number) => `${v * 100}%`;
  const place = { left: percent(x), top: percent(y), width: percent(w), height: percent(h), "--fit": Math.sqrt(weight(line.text)).toFixed(2), ...(shot.hue !== null && { "--hue": shot.hue.toFixed(0) }) } as CSSProperties;
  return (
    <div className="spot" style={place} data-high={y < 0.5} data-right={x > 0.5}>
      <p ref={box} className="scene" data-gone={gone} aria-label={line.text || undefined}>
        {line.until ? <Dots gone={line.gone!} heard={heard} /> : parts.map((p, i) => <Fragment key={i}><span data-held={i === held} aria-hidden="true">{p.text.trimEnd()}</span>{p.text.trimEnd() !== p.text && " "}</Fragment>)}
      </p>
    </div>
  );
}
