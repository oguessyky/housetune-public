"use client";
import { useEffect, useRef, type ReactNode, type RefObject } from "react";

/** The button something belongs to, or where the mouse or a finger was. */
export type Place = HTMLElement | { x: number; y: number };

/** A small box beside the button that opened it. Pressing anywhere else closes it. */
export function Popup({ at, name, className = "", onClose, box: given, children }: { at: Place; name: string; className?: string; onClose: () => void; box?: RefObject<HTMLDivElement | null>; children: ReactNode }) {
  const own = useRef<HTMLDivElement>(null), box = given ?? own, closed = useRef(onClose);
  useEffect(() => { closed.current = onClose; }, [onClose]);
  useEffect(() => {
    const el = box.current!, by = at instanceof HTMLElement ? at.getBoundingClientRect() : { top: at.y, bottom: at.y, left: at.x, right: at.x + 288 }, up = by.top > innerHeight / 2;
    el.style.left = `${Math.max(12, Math.min(innerWidth - 300, by.left < innerWidth / 3 ? by.left : by.right - 288))}px`;
    el.style.maxHeight = `${(up ? by.top : innerHeight - by.bottom) - 18}px`;
    if (up) el.style.bottom = `${innerHeight - by.top + 6}px`; else el.style.top = `${by.bottom + 6}px`;
    const shut = (e: Event) => { if ((e as ToggleEvent).newState === "closed") closed.current(); };
    el.addEventListener("toggle", shut);
    el.showPopover();
    return () => el.removeEventListener("toggle", shut);
  }, [at, box]);
  return <div ref={box} popover="auto" className={`menu ${className}`} role="dialog" aria-label={name}>{children}</div>;
}
