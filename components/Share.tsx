"use client";
import { useEffect, useRef, useState } from "react";
import { heardBy } from "../lib/share-link.ts";
import { ADMIN } from "../lib/side.ts";
import type { Song } from "../lib/songs.ts";
import { Heard, useHeard } from "./Heard.tsx";
import { ask, clock } from "./kept.ts";
import { Popup, type Place } from "./Popup.tsx";

const LOST = "The link could not be made. Is Housetune still running?";

/** A link to a song that does not say which one, from its start or from where it is now. */
export function Share({ song, time, at, onClose }: { song: Song; time: number; at: Place; onClose: () => void }) {
  const [here] = useState(Math.floor(time)), [fromHere, setFromHere] = useState(false);
  const [code, setCode] = useState(""), [note, setNote] = useState<string | null>(null), field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let still = true;
    setCode(""); setNote(null);
    void ask<{ code: string }>("/api/share", { method: "POST", body: JSON.stringify({ song: song.id, at: fromHere ? here : 0 }) }).then((made) => {
      if (still) { if (made) setCode(made.code); else setNote(LOST); }
    });
    return () => { still = false; };
  }, [song.id, here, fromHere]);
  const theirs = useHeard(song, ADMIN), made = !code || ADMIN && !theirs.is ? null : heardBy(location.origin, code, theirs.is), link = made?.link ?? "";
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setNote("Copied."); }
    catch { field.current?.select(); setNote("Press Ctrl+C to copy it."); }      // a browser may not allow it
  };
  return (
    <Popup at={at} name={`Share ${song.title}`} onClose={onClose}>
      <p className="truncate font-semibold">Share {song.title}</p>
      <div className="flex items-center gap-3">
        <input ref={field} className="search text-sm" readOnly value={link} aria-label="Link to this song" onFocus={(e) => e.target.select()} />
        <button className="switch strong" disabled={!link} onClick={() => void copy()}>Copy</button>
      </div>
      {here > 0 && <label className="choice"><span>Start at {clock(here)}</span><input type="checkbox" className="onoff" role="switch" checked={fromHere} onChange={(e) => setFromHere(e.target.checked)} /></label>}
      <p role="status" className="soft text-sm pt-1">{note ?? made?.says ?? (theirs.known && !theirs.is ? LOST : "")}</p>
      {ADMIN && <Heard of={theirs} />}
    </Popup>
  );
}
