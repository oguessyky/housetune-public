"use client";
import { useMemo, useState, type CSSProperties, type PointerEvent } from "react";
import { activeLine, type Line } from "../lib/lrc.ts";
import type { Rhythm } from "../lib/rhythm.ts";
import { clock } from "./kept.ts";

const BARS = 180, THUMB = 14;
const REST = Array.from({ length: BARS }, (_, b) => `M${b + 0.5} 1V${(0.9 - 0.12 * Math.abs(Math.sin(b * 0.21) * Math.sin(b * 0.047))).toFixed(3)}`).join("");
type Props = { time: number; length: number; rhythm: Rhythm | null; lines: Line[] | null; disabled: boolean; onSeek: (to: number) => void };

/** The place in the song. Its shape is drawn once it is learned; pointing at it tells where a press would go. */
export function Seek({ time, length, rhythm, lines, disabled, onSeek }: Props) {
  const [look, setLook] = useState<{ x: number; at: number; line: string } | null>(null);
  const shape = useMemo(() => {
    if (!rhythm) return null;
    const { low, mid, high } = rhythm.levels, per = low.length / BARS;
    return Array.from({ length: BARS }, (_, b) => {
      let sum = 0, n = 0;
      for (let i = Math.floor(b * per); i < Math.max(Math.floor(b * per) + 1, (b + 1) * per) && i < low.length; i++, n++) sum += low[i] * 0.4 + mid[i] * 0.4 + high[i] * 0.2;
      return `M${b + 0.5} 1V${(1 - Math.max(0.06, (sum / (n || 1)) * 0.95)).toFixed(3)}`;
    }).join("");
  }, [rhythm]);
  const at = length ? Math.min(1, time / length) : 0;
  const point = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled || !length) return;
    const box = e.currentTarget.getBoundingClientRect(), x = Math.min(box.width, Math.max(0, e.clientX - box.left));
    const there = Math.min(1, Math.max(0, (x - THUMB / 2) / (box.width - THUMB))) * length;
    setLook({ x, at: there, line: lines?.[activeLine(lines, there)]?.text ?? "" });
  };
  const away = () => setLook(null);
  return (
    <div className="seek text-sm tabular-nums soft">
      <span className="text-right">{clock(time)}</span>
      <div className="seek-box" style={{ "--at": at } as CSSProperties} onPointerMove={point} onPointerDown={point} onPointerLeave={away} onPointerCancel={away}
        onPointerUp={(e) => { if (e.pointerType !== "mouse") away(); }}>
        {!shape && !disabled && <svg className="shape wave" viewBox={`0 0 ${BARS} 1`} preserveAspectRatio="none" aria-hidden="true"><path d={REST} /></svg>}
        {shape && ["", " done"].map((kind) => (
          <svg key={kind} className={`shape${kind}`} viewBox={`0 0 ${BARS} 1`} preserveAspectRatio="none" aria-hidden="true"><path d={shape} /></svg>
        ))}
        <input className="slider" type="range" min={0} max={length || 1} step={0.001} value={Math.min(time, length || 1)} disabled={disabled} aria-label="Place in the song"
          aria-valuetext={`${clock(time)} of ${clock(length)}`} onChange={(e) => onSeek(Number(e.target.value))}
          onKeyDown={(e) => { const by = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 }[e.key]; if (by) { e.preventDefault(); onSeek(time + by); } }} />
        {look && <>
          <i className="there" style={{ left: look.x }} />
          <span className="look" style={{ left: `clamp(4rem, ${look.x}px, calc(100% - 4rem))` }} role="presentation"><b>{clock(look.at)}</b>{look.line && <span>{look.line}</span>}</span>
        </>}
      </div>
      <span>{clock(length)}</span>
    </div>
  );
}
