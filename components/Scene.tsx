"use client";
import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { Line } from "../lib/lrc.ts";
import { ANY, LOOK, SPOTS, WIDE_SPOTS, heldWord, planLine, strengthOf, studyOf, type Plan, type Study } from "../lib/scene.ts";
import { singing } from "../lib/singing.ts";
import { Dots } from "./Dots.tsx";
import { useNow } from "./Words.tsx";

export type Source = HTMLVideoElement | HTMLImageElement | null;
/** `light` is null where there is no picture: the words have the colours of the theme then. */
type Shot = Omit<Plan, "light"> & { line: number; light: boolean | null; narrow: boolean };
const LINGER = 3, NARROW = "(max-width: 860px)", FAR = 0.62;      // how bright a cover is behind the words, as .far in globals.css

/** The part of the picture that is seen just now, for when nothing is known about the rest. A cover is shown soft and dark. */
function look(from: Source, canvas: HTMLCanvasElement, shape: number): Study | null {
  if (!from) return null;
  const film = from instanceof HTMLVideoElement, [w, h] = film ? [from.videoWidth, from.videoHeight] : [from.naturalWidth, from.naturalHeight], { width, height } = LOOK;
  if (!w || !h) return null;
  const cut = w / h > shape ? { w: h * shape, h } : { w, h: w / shape };
  canvas.width = width; canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  try {
    context.drawImage(from, (w - cut.w) / 2, (h - cut.h) / 2, cut.w, cut.h, 0, 0, width, height);
    const picture = context.getImageData(0, 0, width, height);
    if (!film) for (let i = 0; i < picture.data.length; i++) picture.data[i] *= FAR;
    return studyOf([picture], shape, 1, !film);
  } catch { return null; }
}
/** How much room a line takes: letters without spaces between are twice as wide. */
const weight = (text: string) => [...text].reduce((n, c) => n + (c > "\u2e80" ? 2 : 1), 0);

/** One line at a time, standing in the picture where it stays calm, light or dark as the picture asks for, in the light of that place. Its words arrive as they are sung. */
export function Scene({ lines, heard, source, study }: { lines: Line[]; heard: () => number; source: () => Source; study: Study | null }) {
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), now = useNow(lines, heard, 0.55);      // the last line has left before the first word of this one
  const [shots, setShots] = useState<Shot[]>([]), known = useRef(study);
  useEffect(() => { known.current = study; }, [study]);
  useEffect(() => {
    canvas.current ??= document.createElement("canvas");
    const el = box.current!, line = lines[now], shape = el.clientWidth / el.clientHeight || 1, narrow = matchMedia(NARROW).matches, from = source();
    const all = from instanceof HTMLVideoElement ? known.current : null, seen = all ?? (line?.text || line?.until ? look(from, canvas.current, shape) : null);
    setShots((before) => {
      const last = before.at(-1);
      if (last?.line === now) return before;
      let plan: Omit<Plan, "light"> & { light: boolean | null };
      if (seen && line) {
        const until = Math.max(line.time, Math.min(lines[now + 1]?.time ?? Infinity, (singing(line.text, line.time, lines[now + 1]?.time ?? line.time + 8, line.words).at(-1)?.to ?? line.time) + LINGER));
        plan = planLine(seen, all ? line.time - 0.5 : 0, all ? until : 0, { shape, narrow }, last && last.light !== null && last.narrow === narrow ? { spot: last.spot, light: last.light, at: all ? last.at : 0 } : null);
        plan.at = line.time;
        if (!all && from instanceof HTMLVideoElement) plan.shade = Math.max(plan.shade, ANY);      // it is not known what comes while the line stands
      } else plan = { spot: Math.floor(Math.max(0, now) / 4) % (narrow ? WIDE_SPOTS : SPOTS).length, light: null, shade: ANY, hue: null, at: 0 };      // nothing to stand clear of: it moves on every fourth line, for the look of it
      return [...(last ? [last] : []), { ...plan, line: now, narrow }];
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
        for (const layer of el.children) parts.forEach((p, i) => { (layer.children[i] as HTMLElement).dataset.here = String(time >= p.from); });
        el.dataset.over = String(time > parts.at(-1)!.to + LINGER);
      }
      request = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(request);
  }, [parts, heard, gone, line]);
  const { x, y, w, h } = (shot.narrow ? WIDE_SPOTS : SPOTS)[shot.spot], percent = (v: number) => `${v * 100}%`;
  const place = { left: percent(x), top: percent(y), width: percent(w), height: percent(h), "--fit": Math.sqrt(weight(line.text)).toFixed(2), "--wide": w, "--shade": percent(Number(strengthOf(shot.shade).toFixed(3))), ...(shot.hue !== null && { "--hue": shot.hue.toFixed(0) }) } as CSSProperties;
  const words = parts.map((p, i) => <Fragment key={i}><span data-held={i === held} aria-hidden="true">{p.text.trimEnd()}</span>{p.text.trimEnd() !== p.text && " "}</Fragment>);
  return (
    <div className="spot" style={place} data-words={shot.light === null ? undefined : shot.light ? "light" : "dark"} data-loud={shot.shade > 0.4} data-high={y < 0.3} data-right={x > 0.5}>
      <p ref={box} className="scene" data-gone={gone} aria-label={line.text || undefined}>
        {/* what helps the words lies under all of them, so that no word shades the one before it */}
        {line.until ? <Dots gone={line.gone!} heard={heard} /> : <><b className="under-it" aria-hidden="true">{words}</b><b>{words}</b></>}
      </p>
    </div>
  );
}
