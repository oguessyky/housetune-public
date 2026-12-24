"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { activeLine, stepsAway, type Line } from "../lib/lrc.ts";
import { EASE, GLIDE, wait } from "../lib/glide.ts";
import { follow } from "../lib/pace.ts";
import { Reading } from "../lib/reading.ts";
import { Dots } from "./Dots.tsx";
import { calm } from "./kept.ts";

/** The line being sung. It is told a little early, so its move is over when the voice is there. */
export function useNow(lines: { time: number }[] | null, heard: () => number, early = 0.3): number {
  const [now, setNow] = useState(-1);
  useEffect(() => {
    if (!lines) { setNow(-1); return; }
    return follow(heard, (time) => setNow(activeLine(lines, time + early)), 40);
  }, [lines, heard, early]);
  return now;
}

/** What lights up around the line being sung: a star before it, and an arc over and under it. */
function Spark() {
  const box = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {      // a line that wraps is narrower than its box, so its words are measured
    const words = document.createRange(), line = box.current!.parentElement!;
    words.selectNodeContents(line); words.setStartAfter(box.current!);
    const fit = () => {
      const w = words.getBoundingClientRect(), l = line.getBoundingClientRect(), scale = l.width / line.offsetWidth;
      if (box.current) { box.current.style.left = `${Math.max(0, (w.left - l.left) / scale)}px`; box.current.style.right = `${Math.max(0, (l.right - w.right) / scale)}px`; }
    };
    fit();
    const sized = new ResizeObserver(fit);
    sized.observe(line);
    return () => sized.disconnect();
  }, []);
  return <span ref={box} className="spark" aria-hidden="true">
    <svg className="star" viewBox="0 0 20 20"><path d="M10 0Q10.900 9.100 20 10 10.900 10.900 10 20 9.100 10.900 0 10 9.100 9.100 10 0z" /></svg>
    <svg className="arc over-it" viewBox="0 0 100 14" preserveAspectRatio="none"><path d="M0 14Q46-12 100 12 48-6 0 14z" /></svg>
    <svg className="arc under-it" viewBox="0 0 100 14" preserveAspectRatio="none"><path d="M0 2Q52 26 100 0 54 20 0 2z" /></svg>
  </span>;
}

const SCROLLS = new Set(["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"]);
/** Lyrics in a column at one side, that move with the song; pressing a line goes to it. */
export function Words({ look = "glow", lines, plain, heard, onSeek }: { look?: "glow" | "flow"; lines: Line[] | null; plain: string | null; heard: () => number; onSeek: (time: number) => void }) {
  const box = useRef<HTMLDivElement>(null), reader = useRef(new Reading()), back = useRef(0), now = useNow(lines, heard);
  const steps = useMemo(() => stepsAway(lines ?? [], now), [lines, now]);
  const settle = useCallback(() => {
    const el = box.current, at = Math.max(0, now), line = el?.querySelector<HTMLElement>(`[data-line="${at}"]`);
    if (!line || !el || reader.current.left(performance.now())) return;
    const top = el.scrollTop, high = el.clientHeight;
    el.scrollTop = line.offsetTop + line.offsetHeight / 2 - high * (look === "flow" ? 0.4 : 0.5);
    const by = Math.max(-high * 0.6, Math.min(high * 0.6, el.scrollTop - top)), from = el.scrollTop - high * 0.7, to = el.scrollTop + high * 1.7;
    if (!by || calm()) return;
    // the column is at its new place at once, and each line glides there from where it was seen. All are measured before any is moved: the browser lays the page out once then
    const seen = [...el.querySelectorAll<HTMLElement>("[data-line]")].filter((each) => each.offsetTop + each.offsetHeight >= from && each.offsetTop <= to)
      .map((each) => ({ each, still: parseFloat(getComputedStyle(each).translate.split(" ")[1] ?? "0") || 0 }));      // it may still be on its way
    for (const { each, still } of seen) {
      each.getAnimations().filter((a) => a.id === "glide").forEach((a) => a.cancel());
      each.animate({ translate: [`0 ${by + still}px`, "0 0"] }, { id: "glide", duration: GLIDE, delay: wait(Number(each.dataset.line) - at), easing: EASE, fill: "backwards" });
    }
  }, [now, look]);
  const latest = useRef(settle);
  useEffect(() => { latest.current = settle; settle(); }, [settle, lines]);

  // someone reading ahead is left alone, and a few seconds after their last scroll the song's own line comes back, also while it is paused
  const wake = useCallback(() => {
    clearTimeout(back.current);
    const left = reader.current.left(performance.now());
    if (left) back.current = window.setTimeout(() => { if (reader.current.left(performance.now())) wake(); else latest.current(); }, left);
  }, []);
  useEffect(() => () => clearTimeout(back.current), []);
  const reading = () => { reader.current.touched(performance.now()); wake(); };
  return (
    <div className={`words ${look}`} ref={box} onWheel={reading} onTouchMove={reading} onScroll={() => reader.current.rolled(performance.now())}
      onKeyDown={(e) => { if (SCROLLS.has(e.key)) reading(); }} role="region" aria-label="Lyrics" tabIndex={0}>
      <div className="arrive" style={{ paddingBlock: "50cqh" }}>
        {lines?.map((line, i) => line.text ? (
          <button key={i} data-line={i} className={`lyric${i === now ? " now" : i < now ? " sung" : ""}`} data-away={steps[i]}
            aria-current={i === now} onClick={() => { reader.current.over(); onSeek(line.time); }}>
            {look === "glow" && steps[i] < 2 && <Spark />}{line.text}
          </button>
        ) : <div key={i} data-line={i} className={`rest${line.until && i === now ? " now" : ""}`} aria-hidden={!line.until || i !== now}>{line.gone && <Dots gone={line.gone} heard={heard} />}</div>)}
        {plain && <p className="untimed">{plain}</p>}
      </div>
    </div>
  );
}
