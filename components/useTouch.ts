"use client";
import { useCallback, useEffect, useRef, type MouseEvent, type TouchEvent } from "react";
import { swipeOf, wheelTo } from "../lib/touch.ts";
import type { Place } from "./Popup.tsx";

/** For what holds a slider from 0 to 1: the mouse wheel over it moves it, and not the page. */
export function useWheel(value: number, onChange: (to: number) => void) {
  const now = useRef({ value, onChange });
  useEffect(() => { now.current = { value, onChange }; });
  return useCallback((el: HTMLElement | null) => {
    if (!el) return;
    const turn = (e: WheelEvent) => {
      if (!e.deltaY || e.ctrlKey) return;
      e.preventDefault();
      const to = wheelTo(now.current.value, e.deltaY, e.deltaMode);
      now.current.value = to; now.current.onChange(to);          // several notches can come before the next drawing
    };
    el.addEventListener("wheel", turn, { passive: false });      // React's own listener may not hold the page still
    return () => el.removeEventListener("wheel", turn);
  }, []);
}

/** A finger that goes across something. What is on a slider stays with the slider. */
export function useSwipe(onSwipe: (way: NonNullable<ReturnType<typeof swipeOf>>) => void) {
  const from = useRef<{ x: number; y: number; at: number } | null>(null);
  return {
    onTouchStart: (e: TouchEvent) => {
      const { clientX: x, clientY: y } = e.touches[0];
      from.current = e.touches.length > 1 || (e.target as HTMLElement).closest('input, .singer, [role="slider"], .seek') ? null : { x, y, at: e.timeStamp };
    },
    onTouchEnd: (e: TouchEvent) => {
      const f = from.current, { clientX: x, clientY: y } = e.changedTouches[0];
      from.current = null;
      const way = f && swipeOf(x - f.x, y - f.y, e.timeStamp - f.at);
      if (way) onSwipe(way);
    },
    onTouchCancel: () => { from.current = null; },
  };
}

const HOLD = 450;
/** The menu of a row: the right mouse button, or a finger that stays on it. With `hold` a finger does that instead, at once and not when it leaves (D131). */
export function useHold(open: (at: Place) => void, hold?: () => void) {
  const held = useRef<{ x: number; y: number; long: boolean; timer: ReturnType<typeof setTimeout> } | null>(null);
  const off = (row: EventTarget & HTMLElement) => { clearTimeout(held.current?.timer); held.current = null; delete row.dataset.pressed; };
  return {
    onContextMenu: (e: MouseEvent<HTMLElement>) => { e.preventDefault(); if (!held.current) open({ x: e.clientX, y: e.clientY }); },
    onTouchStart: (e: TouchEvent<HTMLElement>) => {
      const row = e.currentTarget, { clientX: x, clientY: y } = e.touches[0];
      if (e.touches.length > 1 || (e.target as HTMLElement).closest(".key")) return;
      held.current = { x, y, long: false, timer: setTimeout(() => { if (held.current) { held.current.long = true; row.dataset.pressed = "true"; navigator.vibrate?.(12); hold?.(); } }, HOLD) };
    },
    onTouchMove: (e: TouchEvent<HTMLElement>) => { const h = held.current, t = e.touches[0]; if (h && !(hold && h.long) && Math.hypot(t.clientX - h.x, t.clientY - h.y) > 10) off(e.currentTarget); },
    // it opens when the finger leaves: a menu that opens under it would be closed by its leaving. After `hold` its leaving is no press on the row
    onTouchEnd: (e: TouchEvent<HTMLElement>) => { const h = held.current; off(e.currentTarget); if (h?.long) { e.preventDefault(); if (!hold) setTimeout(() => open({ x: h.x, y: h.y }), 0); } },
    onTouchCancel: (e: TouchEvent<HTMLElement>) => off(e.currentTarget),
  };
}
