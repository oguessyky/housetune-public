"use client";
import { useEffect, useState } from "react";
import { staysFor } from "../lib/aside.ts";
import { lyricsPage } from "../lib/pages.ts";
import { ADMIN } from "../lib/side.ts";
import { Icon } from "./Icon.tsx";
import { Go } from "./Songs.tsx";

const known = new Set<string>();       // what was said in this visit, whichever song it was about
const AGAIN = 8000;                    // milliseconds it stays when it was asked for

/** What is said of a song's lyrics. Over lyrics it goes by itself, and leaves a small button (D148). */
export function Aside({ says, over, song, go }: { says: string; over: boolean; song: string; go: (path: string) => void }) {
  const [stays, setStays] = useState(() => staysFor({ over, known: known.has(says) })), [asked, setAsked] = useState(false), open = stays !== 0;
  useEffect(() => { if (over) known.add(says); }, [over, says]);
  useEffect(() => { if (!stays) return; const gone = setTimeout(() => { setStays(0); setAsked(false); }, stays); return () => clearTimeout(gone); }, [stays, asked]);
  if (!over) return <p className="note" role="status">{says}</p>;
  return <>
    {open && <div className="note" data-over="true"><p role="status">{says}</p>{asked && <Go to={lyricsPage(song)} go={go} className="switch">{ADMIN ? "Edit lyrics" : "Suggest better lyrics"}</Go>}</div>}
    <button className="about" aria-label="About these lyrics" title="About these lyrics" aria-expanded={open} data-open={open} onClick={() => { setAsked(!open); setStays(open ? 0 : AGAIN); }}><Icon name={open ? "close" : "about"} size={20} /></button>
  </>;
}
