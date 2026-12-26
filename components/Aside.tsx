"use client";
import { useEffect, useRef, useState } from "react";
import { lyricsPage } from "../lib/pages.ts";
import { ADMIN } from "../lib/side.ts";
import { Icon } from "./Icon.tsx";
import { Go } from "./Songs.tsx";

const AGAIN = 8000;                    // milliseconds it stays open for a finger or a key
const LEFT = 250;                      // and after the mouse has gone, so a hand that slips does not close it

/** What is said of a song's lyrics. Over lyrics it is a small ! in the corner, which opens under the mouse or by a press (D154). */
export function Aside({ says, over, song, go }: { says: string; over: boolean; song: string; go: (path: string) => void }) {
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null), closing = useRef<ReturnType<typeof setTimeout>>(undefined);
  const shut = (after: number) => { clearTimeout(closing.current); closing.current = setTimeout(() => setOpen(false), after); };
  useEffect(() => () => clearTimeout(closing.current), []);
  useEffect(() => {
    if (!open) return;
    const beside = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); }, key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    addEventListener("pointerdown", beside); addEventListener("keydown", key);
    return () => { removeEventListener("pointerdown", beside); removeEventListener("keydown", key); };
  }, [open]);
  if (!over) return <p className="note" role="status">{says}</p>;
  return (
    <div ref={box} className="aside" data-open={open}
      onPointerEnter={(e) => { if (e.pointerType === "mouse") { clearTimeout(closing.current); setOpen(true); } }} onPointerLeave={(e) => { if (e.pointerType === "mouse") shut(LEFT); }}>
      <button className="about" aria-label="About these lyrics" aria-expanded={open}
        onClick={(e) => { if ((e.nativeEvent as PointerEvent).pointerType === "mouse") return; setOpen(!open); if (!open) shut(AGAIN); }}><span><Icon name="mind" size={18} /></span></button>
      <div className="tells" inert={!open}><p>{says}</p><Go to={lyricsPage(song)} go={go} className="switch">{ADMIN ? "Edit lyrics" : "Suggest better lyrics"}</Go></div>
    </div>
  );
}
