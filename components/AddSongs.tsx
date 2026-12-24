"use client";
import { useMemo, useRef, useState } from "react";
import type { Song } from "../lib/songs.ts";
import { FINGERS } from "../lib/touch.ts";
import { Icon } from "./Icon.tsx";
import { Resting } from "./Resting.tsx";
import { Cover } from "./Songs.tsx";
import { usePages } from "./usePages.ts";

/** Finds songs for a playlist while it stays open (D115): a press puts one in, and another takes it out again. */
export function AddSongs({ there, onAdd, onOut }: { there: Song[]; onAdd: (song: Song) => void; onOut: (song: Song) => void }) {
  const [search, setSearch] = useState(""), said = useRef<HTMLParagraphElement>(null), inIt = useMemo(() => new Set(there.map((s) => s.id)), [there]);
  const { rows, next, end, failed, fresh } = usePages<Song>("/api/songs", { q: search || null, sort: search ? "artist" : "newest" }, "songs", (s) => s.id, { version: 0, wait: search ? 180 : 0, on: true });
  const turn = (song: Song, is: boolean) => { if (is) onOut(song); else onAdd(song); if (said.current) said.current.textContent = is ? `${song.title} is taken out.` : `${song.title} is added.`; };
  return (
    <div className="finding">
      <input className="search" type="search" placeholder="Search your music" aria-label="Search for songs to add" value={search} autoFocus={typeof matchMedia !== "undefined" && !matchMedia(FINGERS).matches}
        onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") setSearch(""); }} />
      <p className="soft text-sm py-3">{search ? "Found in your music" : "The newest first"}</p>
      {rows?.map((song) => { const is = inIt.has(song.id); return (
        <div key={song.id} className="row"><button className="pick" aria-pressed={is} onClick={() => turn(song, is)}>
          <Cover song={song} size={44} />
          <span className="min-w-0"><span className="block truncate font-semibold">{song.title}</span><span className="soft block truncate text-sm">{song.artist || "Unknown artist"}</span></span>
          <span className="adds"><Icon name={is ? "check" : "plus"} size={18} />{is ? "In it" : "Add"}</span>
        </button></div>); })}
      {next && <div ref={end}><Resting rows={3} /></div>}
      {!rows?.length && !fresh && !failed && <Resting rows={4} />}
      {!rows?.length && (fresh || failed) && <p className="soft py-4">{failed ? "Your music could not be loaded. It is tried again." : search ? `Nothing matches “${search}”.` : "There is no music yet."}</p>}
      <p ref={said} role="status" className="sr-only" />
    </div>
  );
}
