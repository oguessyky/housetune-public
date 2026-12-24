"use client";
import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from "react";
import type { Playlist } from "../lib/playlists.ts";
import { ADMIN } from "../lib/side.ts";
import type { Song } from "../lib/songs.ts";
import { Icon } from "./Icon.tsx";
import { AddSongs } from "./AddSongs.tsx";
import { ask, call } from "./kept.ts";
import type { OpenMenu } from "./SongMenu.tsx";
import { Resting } from "./Resting.tsx";
import { Go, SongRow } from "./Songs.tsx";
import { useAsked, useRest, useWhole } from "./usePages.ts";
import type { Player } from "./usePlayer.ts";

export const LOST = "That could not be saved. Is Housetune still running?";
export const send = (url: string, method: string, body?: unknown) =>
  call(url, { method, body: body === undefined ? undefined : JSON.stringify(body) }).then((r) => r.ok, () => false);
export const many = (n: number) => `${n} ${n === 1 ? "song" : "songs"}`;
export const long = (s: number) => (s < 60 ? "" : s < 3600 ? `, ${Math.round(s / 60)} min` : `, ${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`);

/** A line to name a new playlist in. */
export function NewPlaylist({ songs, onMade }: { songs?: string[]; onMade: (made: { id: string; name: string }) => void }) {
  const [name, setName] = useState(""), [note, setNote] = useState<string | null>(null);
  const make = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const made = await ask<{ id: string; name: string }>("/api/playlists", { method: "POST", body: JSON.stringify({ name, ids: songs }) });
    if (!made) { setNote(LOST); return; }
    setName(""); setNote(null); onMade(made);
  };
  return (
    <form onSubmit={make}>
      <div className="flex items-center gap-3">
        <input className="search" value={name} maxLength={100} placeholder="New playlist" aria-label="Name of the new playlist" onChange={(e) => setName(e.target.value)} />
        <button className="switch" disabled={!name.trim()}>Make</button>
      </div>
      {note && <p role="alert" className="text-sm" style={{ color: "var(--lamp)" }}>{note}</p>}
    </form>
  );
}

export function Playlists({ go, version }: { go: (path: string) => void; version: number }) {
  const { is, failed } = useAsked<{ playlists: Playlist[] }>("/api/playlists", version), lists = is?.playlists;
  return (
    <section className="page" data-on="true" aria-label="Playlists">
      <div className="sheet">
        <header className="head"><h1>Playlists</h1>{ADMIN && <NewPlaylist onMade={(made) => go(`/playlists/${made.id}`)} />}</header>
        {failed && <p className="soft py-4">Your playlists could not be loaded. Housetune may still be starting; it will try again.</p>}
        {!lists && !failed && <Resting rows={4} square={56} />}
        {lists?.length === 0 && <p className="soft py-4 leading-relaxed">{ADMIN ? "No playlists yet. Name one above, then add songs to it." : "There are no playlists yet."}</p>}
        {lists?.map((l) => (
          <Go key={l.id} to={`/playlists/${l.id}`} go={go} className="row list">
            <span className="stack" data-many={l.covers.length > 3}>
              {l.covers.length ? l.covers.slice(0, l.covers.length > 3 ? 4 : 1).map((id) => <img key={id} src={`/api/songs/${id}/cover?small`} alt="" loading="lazy" />) : <Icon name="list" size={24} />}
            </span>
            <span className="min-w-0"><span className="block truncate font-semibold">{l.name}</span><span className="soft block text-sm">{many(l.songs)}{long(l.length)}</span></span>
          </Go>
        ))}
      </div>
    </section>
  );
}

type OneProps = { id: string; player: Player; go: (path: string) => void; onChanged: () => void; onMenu: OpenMenu; version: number };

export function OnePlaylist({ id, player, go, onChanged, onMenu, version }: OneProps) {
  const { list: found, failed, change: setSongs, reload: load } = useWhole<Song, { name: string }>(`/api/playlists/${id}`, version), songs = found?.songs ?? null, all = !!found?.all, gone = failed === "gone";
  useRest(player, id, songs, all);
  const [name, setName] = useState(""), [kept, setKept] = useState("");
  const [sure, setSure] = useState(false), [adding, setAdding] = useState(false), [note, setNote] = useState<string | null>(null);
  const [held, setHeld] = useState<number | null>(null), [over, setOver] = useState<number | null>(null);
  const said = useRef<HTMLParagraphElement>(null);

  useEffect(() => { if (found) { setName(found.name); setKept(found.name); } }, [found?.name]);

  const queue = (list: Song[]) => ({ songs: list, next: null, playlist: id, name: kept });
  /** What is seen changes at once, and goes back if it could not be saved. */
  const change = async (list: Song[], saving: Promise<boolean>) => {
    setSongs(list); player.requeue(id, list);
    if (await saving) setNote(null); else { setNote(LOST); load(); }
  };
  const put = (from: number, to: number) => {
    if (!songs || !all || from === to || to < 0 || to >= songs.length) return;
    const list = [...songs], [song] = list.splice(from, 1);
    list.splice(to, 0, song);
    if (said.current) said.current.textContent = `${song.title} is now number ${to + 1}`;
    void change(list, send(`/api/playlists/${id}`, "PATCH", { order: list.map((s) => s.id) }));
  };
  const out = (song: Song) => void change(songs!.filter((s) => s.id !== song.id), send(`/api/playlists/${id}/songs?song=${song.id}`, "DELETE"));
  const under = (e: PointerEvent) => { const row = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-at]"); return row ? Number(row.dataset.at) : null; };
  const rename = async () => {
    const to = name.trim();
    if (!to || to === kept) { setName(kept); return; }
    if (await send(`/api/playlists/${id}`, "PATCH", { name: to })) { setKept(to); setName(to); setNote(null); } else { setName(kept); setNote(LOST); }
  };

  return (
    <section className="page" data-on="true" aria-label={kept || "Playlist"}>
      <div className="sheet arrive">
        <Go to="/playlists" go={go} className="quiet inline-block text-sm">All playlists</Go>
        {gone ? <p className="soft py-4">This playlist is not here any more.</p> : songs && <>
          <header className="head">
            {!ADMIN ? <h1>{kept}</h1> : <input className="title" value={name} maxLength={100} aria-label="Name of this playlist" title="Press to rename" onChange={(e) => setName(e.target.value)} onBlur={() => void rename()}
              onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { setName(kept); } }} />}
            {adding ? <button className="switch strong justify-self-start" onClick={() => setAdding(false)}>Done</button> : <div className="flex flex-wrap items-center gap-3">
              <button className={songs.length || !ADMIN ? "switch strong" : "switch"} disabled={!songs.length} onClick={() => { void player.setShuffle(false, songs); player.play(songs[0], queue(songs)); }}>Play</button>
              <button className="switch" disabled={!all || songs.length < 2} onClick={() => { void player.setShuffle(true, songs); player.play(songs[Math.floor(Math.random() * songs.length)], queue(songs)); }}>Shuffle</button>
              {ADMIN && <button className={songs.length ? "switch" : "switch strong"} disabled={!all} onClick={() => setAdding(true)}>Add songs</button>}
              <span className="soft text-sm">{many(found!.count)}{long(all ? songs.reduce((s, x) => s + (x.duration ?? 0), 0) : found!.length)}</span>
              {!ADMIN ? null : sure ? <span className="flex items-center gap-3 ml-auto text-sm">Delete this playlist? The songs stay.
                <button className="switch" onClick={async () => { if (await send(`/api/playlists/${id}`, "DELETE")) { onChanged(); go("/playlists"); } else setNote(LOST); }}>Delete</button>
                <button className="quiet" autoFocus onClick={() => setSure(false)}>Keep it</button></span>
                : <button className="quiet text-sm ml-auto" onClick={() => setSure(true)}>Delete playlist</button>}
            </div>}
          </header>
          {adding && <AddSongs there={songs} onAdd={(song) => void change([...songs, song], send(`/api/playlists/${id}/songs`, "POST", { ids: [song.id] }))} onOut={out} />}
          {ADMIN && !adding && !songs.length && <p className="soft py-4 leading-relaxed">Nothing in it yet.</p>}
          {!adding && songs.map((song, i) => (
            <div key={song.id} data-at={i} draggable={ADMIN && all} data-held={held === i} data-over={over === i && held !== i ? (held! > i ? "above" : "below") : undefined} className="held"
              onDragStart={(e) => { setHeld(i); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", song.title); }}
              onDragOver={(e) => { if (held !== null) { e.preventDefault(); setOver(i); } }} onDragEnd={() => { setHeld(null); setOver(null); }}
              onDrop={(e) => { if (held !== null) { e.preventDefault(); put(held, i); } setHeld(null); setOver(null); }}>
              <SongRow song={song} current={song.id === player.song?.id} playing={player.playing} onPick={() => player.pick(song, queue(songs))} onMenu={ADMIN ? (s, at) => onMenu(s, at, () => out(s)) : onMenu}>
                {ADMIN && <span className="flex">
                  <button className="key grip by-finger" disabled={!all} aria-label={`Move ${song.title}. Drag it, or use the up and down keys`} title="Drag to move" onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); /* a finger that waits on it does not ask for the menu */ }}
                    onKeyDown={(k) => { const by = { ArrowUp: -1, ArrowDown: 1 }[k.key]; if (by) { k.preventDefault(); put(i, i + by); } }}
                    onPointerDown={(p) => { p.currentTarget.setPointerCapture(p.pointerId); setHeld(i); }} onPointerMove={(p) => { if (held !== null) setOver(under(p)); }}
                    onPointerUp={(p) => { const to = under(p); if (held !== null && to !== null) put(held, to); setHeld(null); setOver(null); }} onPointerCancel={() => { setHeld(null); setOver(null); }}>
                    <Icon name="grip" size={18} /></button>
                  <button className="key by-mouse" disabled={!all || i === 0} aria-label={`Move ${song.title} up`} title="Move up" onClick={() => put(i, i - 1)}><Icon name="up" size={20} /></button>
                  <button className="key by-mouse" disabled={!all || i === songs.length - 1} aria-label={`Move ${song.title} down`} title="Move down" onClick={() => put(i, i + 1)}><Icon name="down" size={20} /></button>
                  <button className="key by-mouse" aria-label={`Take ${song.title} out of this playlist`} title="Take out of this playlist"
                    onClick={() => out(song)}><Icon name="close" size={20} /></button>
                </span>}
              </SongRow>
            </div>
          ))}
        </>}
        {!songs && !gone && !failed && <Resting />}
        {songs && !all && !gone && !adding && <Resting rows={2} />}
        {failed === "lost" && <p role="status" className="soft py-2">Housetune does not answer just now. It is asked again by itself.</p>}
        {note && <p role="alert" className="py-2" style={{ color: "var(--lamp)" }}>{note}</p>}
        <p ref={said} role="status" className="sr-only" />
      </div>
    </section>
  );
}
