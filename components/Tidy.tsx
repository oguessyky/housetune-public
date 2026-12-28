"use client";
import { useEffect, useState } from "react";
import type { Gone, Twin } from "../lib/removed.ts";
import { SOURCES } from "../lib/source.ts";
import { ask, clock } from "./kept.ts";
import { LOST, send } from "./Playlists.tsx";
import { Cover } from "./Songs.tsx";
import { useAsked } from "./usePages.ts";
import type { Player } from "./usePlayer.ts";
import { Twice } from "./Twice.tsx";

const FEW = 3;
const size = (bytes: number) => (bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : bytes < 1e9 ? `${Math.round(bytes / 1e6)} MB` : `${(bytes / 1e9).toFixed(1)} GB`);
const Alert = ({ says }: { says: string | null }) => says && <p role="alert" className="text-sm py-1" style={{ color: "var(--lamp)" }}>{says}</p>;

type Pairs = { groups: Twin[][]; more: number };
/** Warns of songs that were brought in twice (D114). Nothing is removed by itself: they may be two recordings. */
export function Twins({ player, version, onRemoved }: { player: Player; version: string; onRemoved: (id: string) => void }) {
  const { is } = useAsked<Pairs>("/api/twins", version), [now, setNow] = useState<Pairs | null>(null), [all, setAll] = useState(false), [note, setNote] = useState<string | null>(null);
  useEffect(() => { if (is) setNow(is); }, [is]);
  if (!now?.groups.length) return null;
  const count = now.groups.length + now.more, shown = all ? now.groups : now.groups.slice(0, FEW);
  const both = async (group: Twin[]) => { const left = await ask<Pairs>("/api/twins", { method: "POST", body: JSON.stringify({ ids: group.map((s) => s.id) }) }); if (left) { setNow(left); setNote(null); } else setNote(LOST); };
  const out = async (song: Twin) => { if (await send(`/api/songs/${song.id}`, "DELETE")) { setNow({ ...now, groups: now.groups.map((g) => g.filter((s) => s.id !== song.id)).filter((g) => g.length > 1) }); setNote(null); onRemoved(song.id); } else setNote(LOST); };
  return (
    <section className="twins" aria-label="Songs that may be here twice">
      <h2>{count === 1 ? "One song may be here twice" : `${count} songs may be here twice`}</h2>
      {shown.map((group) => <div key={group.map((s) => s.id).join()}>
        {group.map((s) => <div key={s.id} className="tidy">
          <button className="relative" aria-label={`Play ${s.title}, ${s.type}`} title="Play" onClick={() => player.pick(s, { songs: [s], next: null, playlist: null, name: "your imports" })}><Cover song={s} size={44} /></button>
          <span className="min-w-0"><b className="block truncate">{s.title}</b>
            <span className="soft origin text-sm"><span>{s.artist || "Unknown artist"}</span><span>{clock(s.duration)}</span><span>{SOURCES[s.source]}</span><span>{s.type}</span>{s.lists > 0 && <span>In {s.lists} {s.lists === 1 ? "playlist" : "playlists"}</span>}</span></span>
          <Twice of={`${s.title}, ${s.type}`} className="switch" asks="Remove this one?" onYes={() => void out(s)} />
        </div>)}
        <button className="quiet text-sm" onClick={() => void both(group)}>Keep {group.length > 2 ? "all" : "both"}, they are different</button>
      </div>)}
      {!all && now.groups.length > FEW && <div><button className="quiet text-sm" onClick={() => setAll(true)}>Show the other {now.groups.length - FEW}</button></div>}
      <Alert says={note} />
    </section>
  );
}

/** What was taken out: it can be put back, or its files deleted for good. */
export function Removed({ version, onBack }: { version: string; onBack: () => void }) {
  const { is } = useAsked<{ songs: Gone[] }>("/api/removed", version), [now, setNow] = useState<Gone[]>([]), [sure, setSure] = useState(false), [note, setNote] = useState<string | null>(null);
  useEffect(() => { if (is) setNow(is.songs); }, [is]);
  if (!now.length) return null;
  const own = now.filter((s) => s.own), files = `${own.length} ${own.length === 1 ? "file" : "files"}`;
  const change = async (method: "POST" | "DELETE", ids: string[]) => { const left = await ask<{ songs: Gone[] }>("/api/removed", { method, body: JSON.stringify({ ids }) }); setSure(false); if (!left) { setNote(LOST); return; } setNow(left.songs); setNote(null); if (method === "POST") onBack(); };
  return (
    <details className="named"><summary>Removed songs ({now.length})</summary>
      <div className="max-w-2xl">
        {now.map((s) => <div key={s.id} className="tidy">
          <Cover song={s} size={44} />
          <span className="min-w-0"><b className="block truncate">{s.title}</b><span className="soft block truncate text-sm">{s.artist || "Unknown artist"}{!s.own && ". Its file stays in your music folder"}</span></span>
          <button className="switch" aria-label={`Put back ${s.title}`} onClick={() => void change("POST", [s.id])}>Put back</button>
        </div>)}
        {own.length > 0 && (sure ? <p className="flex flex-wrap items-center gap-3 py-2">Delete {files} for good? This cannot be undone.
          <button className="switch" onClick={() => void change("DELETE", own.map((s) => s.id))}>Delete</button><button className="quiet" autoFocus onClick={() => setSure(false)}>{own.length === 1 ? "Keep it" : "Keep them"}</button></p>
          : <button className="quiet text-sm" onClick={() => setSure(true)}>Delete {files} for good ({size(own.reduce((n, s) => n + s.size, 0))})</button>)}
        <Alert says={note} />
      </div>
    </details>
  );
}
