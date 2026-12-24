"use client";
import { useEffect, useRef, type KeyboardEvent, type ReactNode, type RefObject } from "react";

/** The button something belongs to, or where the mouse or a finger was. */
export type Place = HTMLElement | { x: number; y: number };

const USES = "button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary";

/** A small box beside the button that opened it. Pressing anywhere else closes it. For a finger all of the screen around it is a part of it (D107):
 *  a tap there only closes it. With a mouse the press also reaches what it is on. It takes the focus: from the keyboard its first choice has it, and the arrow
 *  keys and Tab go round in it; closing gives it back. */
export function Popup({ at, name, className = "", onClose, box: given, children }: { at: Place; name: string; className?: string; onClose: () => void; box?: RefObject<HTMLDivElement | null>; children: ReactNode }) {
  const own = useRef<HTMLDivElement>(null), menu = useRef<HTMLDivElement>(null), box = given ?? own, closed = useRef(onClose);
  useEffect(() => { closed.current = onClose; }, [onClose]);
  useEffect(() => {
    const over = box.current!, el = menu.current!, by = at instanceof HTMLElement ? at.getBoundingClientRect() : { top: at.y, bottom: at.y, left: at.x, right: at.x + 288 }, up = by.top > innerHeight / 2;
    el.style.left = `${Math.max(12, Math.min(innerWidth - 300, by.left < innerWidth / 3 ? by.left : by.right - 288))}px`;
    el.style.maxHeight = `${(up ? by.top : innerHeight - by.bottom) - 18}px`;
    if (up) el.style.bottom = `${innerHeight - by.top + 6}px`; else el.style.top = `${by.bottom + 6}px`;
    const shut = (e: Event) => { if ((e as ToggleEvent).newState === "closed") closed.current(); };
    over.addEventListener("toggle", shut);
    const keys = at instanceof HTMLElement && at.matches(":focus-visible");
    over.showPopover();
    const room = (up ? by.top : innerHeight - by.bottom) - 18;
    if (el.scrollHeight > room) { el.style.maxHeight = `${innerHeight - 24}px`; el.style[up ? "bottom" : "top"] = `${Math.max(12, innerHeight - 14 - el.scrollHeight)}px`; }      // over its button then, as other menus are
    if (!el.contains(document.activeElement)) ((keys && el.querySelector<HTMLElement>(USES)) || el).focus({ preventScroll: true });
    return () => over.removeEventListener("toggle", shut);
  }, [at, box]);
  // what had the focus is gone when the menu shows something else
  useEffect(() => { if (document.activeElement === document.body && box.current?.matches(":popover-open")) menu.current!.focus({ preventScroll: true }); });
  const step = (e: KeyboardEvent) => {
    const on = e.target as HTMLElement, tab = e.key === "Tab", to = tab ? (e.shiftKey ? -1 : 1) : { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!to || (!tab && on.matches("select, textarea, input:not([type=checkbox])"))) return;
    const all = [...menu.current!.querySelectorAll<HTMLElement>(USES)].filter((el) => el.checkVisibility()), now = all.indexOf(on);
    if (tab && now >= 0 && all[now + to]) return;      // the browser goes there itself
    e.preventDefault();
    all[now < 0 ? (to > 0 ? 0 : all.length - 1) : (now + to + all.length) % all.length]?.focus();
  };
  return <div ref={box} popover="auto" className="around" onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.hidePopover(); }}>
    <div ref={menu} className={`menu ${className}`} role="dialog" aria-label={name} tabIndex={-1} onKeyDown={step}>{children}</div>
  </div>;
}
