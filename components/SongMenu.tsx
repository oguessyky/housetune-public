"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { creditsOf } from "../lib/credits.ts";
import { artistPage } from "../lib/pages.ts";
import type { Playlist } from "../lib/playlists.ts";
import { ADMIN } from "../lib/side.ts";
import type { Song } from "../lib/songs.ts";
import { Icon } from "./Icon.tsx";
import { ask } from "./kept.ts";
import { LOST, NewPlaylist, send } from "./Playlists.tsx";
import { Popup, type Place } from "./Popup.tsx";
import { Go } from "./Songs.tsx";
import type { Player } from "./usePlayer.ts";

export type OpenMenu = (song: Song, at: Place) => void;
type Props = { song: Song; player: Player; at: Place; go: (path: string) => void; onClose: () => void; onChanged: () => void; onShare: () => void; onTiming?: () => void };

/** Everything that can be done with a song, in one place: the same from its row and from the player. */
export function SongMenu({ song, player, at, go, onClose, onChanged, onShare, onTiming }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<"all" | "lists" | "names">("all"), [note, setNote] = useState<string | null>(null);
  const done = (text: string) => { setNote(text); setTimeout(() => box.current?.hidePopover(), 1100); };
  const current = player.song?.id === song.id;
  return (
    <Popup at={at} name={song.title} onClose={onClose} box={box}>
      {view === "all" ? <p className="truncate font-semibold px-3">{song.title}</p>
        : <button className="choice" onClick={() => setView("all")}><Icon name="back" size={20} /><span>{view === "lists" ? "Add to a playlist" : "Edit details"}</span></button>}
      {note ? <p role="status" className="px-3 py-2" style={{ color: "var(--lamp)" }}>{note}</p>
        : ADMIN && view === "lists" ? <Lists song={song} onDone={(text) => { onChanged(); done(text); }} />
        : ADMIN && view === "names" ? <Names song={song} onDone={() => { onChanged(); done("Saved."); }} />
        : <>
          {!current && <button className="choice" onClick={() => { player.add(song, true); done("It plays next."); }}><Icon name="soon" size={20} /><span>Play next</span></button>}
          <button className="choice" onClick={() => { player.add(song, false); done("Added to up next."); }}><Icon name="queue" size={20} /><span>Add to up next</span></button>
          {ADMIN && <button className="choice" onClick={() => setView("lists")}><Icon name="list" size={20} /><span>Add to a playlist</span></button>}
          <button className="choice" onClick={onShare}><Icon name="share" size={20} /><span>Share</span></button>
          {creditsOf(song.artist).slice(0, 3).map((name) => <Go key={name} to={artistPage(name)} go={(to) => { box.current?.hidePopover(); go(to); }} className="choice"><Icon name="person" size={20} /><span className="truncate">More by {name}</span></Go>)}
          {onTiming && <button className="choice" onClick={onTiming}><Icon name="timing" size={20} /><span>Timing of the lyrics</span></button>}
          {ADMIN && <button className="choice" onClick={() => setView("names")}><Icon name="edit" size={20} /><span>Edit details</span></button>}
          {ADMIN && <Heard song={song} />}
        </>}
    </Popup>
  );
}

function Lists({ song, onDone }: { song: Song; onDone: (text: string) => void }) {
  const [lists, setLists] = useState<Playlist[] | null>(null), [note, setNote] = useState<string | null>(null);
  useEffect(() => { void ask<{ playlists: Playlist[] }>("/api/playlists").then((a) => { if (a) setLists(a.playlists); else setNote("Your playlists could not be loaded."); }); }, []);
  const put = async (list: Playlist) => {
    const answer = await ask<{ added: number }>(`/api/playlists/${list.id}/songs`, { method: "POST", body: JSON.stringify({ ids: [song.id] }) });
    if (answer) onDone(answer.added ? `Added to ${list.name}.` : `It is already in ${list.name}.`); else setNote(LOST);
  };
  return <>
    <div className="max-h-56 overflow-y-auto">{lists?.map((l) => <button key={l.id} className="choice" onClick={() => void put(l)}><span className="truncate flex-1">{l.name}</span><span className="soft text-sm">{l.songs}</span></button>)}</div>
    <div className="px-3"><NewPlaylist songs={[song.id]} onMade={(made) => onDone(`Added to ${made.name}.`)} />
      {note && <p role="alert" className="text-sm" style={{ color: "var(--lamp)" }}>{note}</p>}</div>
  </>;
}

/** Whether the people who were invited hear this song. */
function Heard({ song }: { song: Song }) {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => { void ask<{ shared: boolean }>(`/api/songs/${song.id}/shared`).then((a) => setOn(a?.shared ?? null)); }, [song.id]);
  return <label className="choice"><Icon name="people" size={20} /><span className="flex-1">Invited people hear it</span>
    <input type="checkbox" className="onoff" role="switch" checked={!!on} disabled={on === null} onChange={(e) => { const to = e.target.checked; setOn(to); void send(`/api/songs/${song.id}/shared`, "PUT", { shared: to }).then((ok) => { if (!ok) setOn(!to); }); }} /></label>;
}

/** Another name for a song that YouTube or its file calls something else. The file stays as it is. */
function Names({ song, onDone }: { song: Song; onDone: () => void }) {
  const [title, setTitle] = useState(song.title), [artist, setArtist] = useState(song.artist), [note, setNote] = useState<string | null>(null);
  const keep = async (e: FormEvent) => {
    e.preventDefault();
    if (await send(`/api/songs/${song.id}`, "PATCH", { title, artist })) onDone(); else setNote(LOST);
  };
  return (
    <form onSubmit={keep} className="grid gap-2 px-3">
      <label className="text-sm"><span className="soft">Title</span><input className="search" value={title} maxLength={300} onChange={(e) => setTitle(e.target.value)} /></label>
      <label className="text-sm"><span className="soft">Artist, with commas between several</span><input className="search" value={artist} maxLength={300} onChange={(e) => setArtist(e.target.value)} /></label>
      <p className="soft text-sm">The lyrics are looked up again by these names. The file itself is not changed.</p>
      <button className="switch strong justify-self-start" disabled={!title.trim()}>Save</button>
      {note && <p role="alert" className="text-sm" style={{ color: "var(--lamp)" }}>{note}</p>}
    </form>
  );
}
