"use client";
import { useRef, useState, type FormEvent } from "react";
import { creditsOf } from "../lib/credits.ts";
import { Report } from "./Report.tsx";
import { artistPage, lyricsPage } from "../lib/pages.ts";
import type { Playlist } from "../lib/playlists.ts";
import { ADMIN } from "../lib/side.ts";
import type { Song } from "../lib/songs.ts";
import { Heard, useHeard } from "./Heard.tsx";
import { Icon } from "./Icon.tsx";
import { ask } from "./kept.ts";
import { LOST, NewPlaylist, many, send } from "./Playlists.tsx";
import { Popup, type Place } from "./Popup.tsx";
import { Go } from "./Songs.tsx";
import { useAsked } from "./usePages.ts";
import type { Player } from "./usePlayer.ts";

/** `out` takes the song out of the playlist it was opened in. */
export type OpenMenu = (song: Song, at: Place, out?: () => void) => void;
type Props = { song: Song; player: Player; at: Place; go: (path: string) => void; onClose: () => void; onChanged: () => void; onRemoved: (id: string) => void; onShare: () => void; onTiming?: () => void; onOut?: () => void };

/** Everything that can be done with a song, in one place: the same from its row and from the player. */
export function SongMenu({ song, player, at, go, onClose, onChanged, onRemoved, onShare, onTiming, onOut }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<"all" | "lists" | "names" | "report" | "sure">("all"), [note, setNote] = useState<string | null>(null), [out, setOut] = useState(false);
  const done = (text: string) => { setNote(text); setTimeout(() => box.current?.hidePopover(), 1100); };
  const remove = async () => {
    if (await send(`/api/songs/${song.id}`, "DELETE")) { onRemoved(song.id); setNote("Removed. You find it on Import."); setOut(true); } else setNote(LOST);
  };
  const back = async () => { if (await send("/api/removed", "POST", { ids: [song.id] })) { onChanged(); setOut(false); done("It is back."); } else setNote(LOST); };
  const current = player.song?.id === song.id;
  return (
    <Popup at={at} name={song.title} onClose={onClose} box={box}>
      {view === "all" ? <p className="truncate font-semibold px-3">{song.title}</p>
        : <button className="choice" onClick={() => setView("all")}><Icon name="back" size={20} /><span>{TITLES[view]}</span></button>}
      {note ? <div className="flex flex-wrap items-center gap-3 py-2"><p role="status" style={{ color: "var(--lamp)" }}>{note}</p>{ADMIN && out && <button className="switch" onClick={() => void back()}>Undo</button>}</div>
        : ADMIN && view === "sure" ? <>
          <p className="px-3 py-2 leading-relaxed">Remove <b className="break-words">{song.title}</b>? You can put it back on Import.</p>
          <button className="choice" onClick={() => void remove()}><Icon name="bin" size={20} /><span>Yes, remove it</span></button>
          <button className="choice" autoFocus onClick={() => setView("all")}><Icon name="back" size={20} /><span>Keep it</span></button>
        </>
        : ADMIN && view === "lists" ? <Lists songs={[song]} onDone={(text) => { onChanged(); done(text); }} />
        : !ADMIN && view === "report" ? <Report song={song.id} at={current ? player.heard() : null} onDone={done} />
        : ADMIN && view === "names" ? <Names song={song} onDone={() => { onChanged(); done("Saved."); }} />
        : <>
          {!current && <>
            <button className="choice" onClick={() => { player.add(song, true); done("It plays next."); }}><Icon name="soon" size={20} /><span>Play next</span></button>
            <button className="choice" onClick={() => { player.add(song, false); done("Added to up next."); }}><Icon name="queue" size={20} /><span>Add to up next</span></button>
          </>}
          {current && <button className="choice" aria-pressed={player.repeat === "one"} onClick={() => { const on = player.repeat !== "one"; player.repeatAs(on ? "one" : "off"); done(on ? "It is repeated." : "It is not repeated any more."); }}><Icon name="repeat" size={20} /><span>{player.repeat === "one" ? "Stop repeating it" : "Repeat this song"}</span></button>}
          {ADMIN && <button className="choice" onClick={() => setView("lists")}><Icon name="list" size={20} /><span>Add to a playlist</span></button>}
          {onOut && <button className="choice" onClick={() => { onOut(); done("Taken out of this playlist."); }}><Icon name="close" size={20} /><span>Take out of this playlist</span></button>}
          <button className="choice" onClick={onShare}><Icon name="share" size={20} /><span>Share</span></button>
          {creditsOf(song.artist).slice(0, 3).map((name) => <Go key={name} to={artistPage(name)} go={(to) => { box.current?.hidePopover(); go(to); }} className="choice"><Icon name="person" size={20} /><span className="truncate">More by {name}</span></Go>)}
          {onTiming && <button className="choice" onClick={onTiming}><Icon name="timing" size={20} /><span>Timing of the lyrics</span></button>}
          <Go to={lyricsPage(song.id)} go={(to) => { box.current?.hidePopover(); go(to); }} className="choice"><Icon name="words" size={20} /><span>{ADMIN ? "Edit lyrics" : "Suggest better lyrics"}</span></Go>
          {!ADMIN && <button className="choice" onClick={() => setView("report")}><Icon name="flag" size={20} /><span>Something is wrong with the lyrics</span></button>}
          {ADMIN && <button className="choice" onClick={() => setView("names")}><Icon name="edit" size={20} /><span>Edit details</span></button>}
          {ADMIN && <InvitedToo song={song} />}
          {ADMIN && <button className="choice" onClick={() => setView("sure")}><Icon name="bin" size={20} /><span>Remove from your music</span></button>}
        </>}
    </Popup>
  );
}

const TITLES = { lists: "Add to a playlist", names: "Edit details", report: "What is wrong?", sure: "Remove from your music" };
const InvitedToo = ({ song }: { song: Song }) => <Heard of={useHeard(song)} />;

/** The playlists, to put one song or several into, and a field for a new one. */
export function Lists({ songs, onDone }: { songs: Song[]; onDone: (text: string) => void }) {
  const ids = songs.map((s) => s.id), one = songs.length === 1;
  const { is, failed } = useAsked<{ playlists: Playlist[] }>("/api/playlists"), [said, setNote] = useState<string | null>(null), note = said ?? (failed ? "Your playlists could not be loaded. It is tried again." : null);
  const put = async (list: Playlist) => {
    const answer = await ask<{ added: number }>(`/api/playlists/${list.id}/songs`, { method: "POST", body: JSON.stringify({ ids: songs.map((s) => s.id) }) });
    if (answer) onDone(answer.added ? `Added ${one ? "" : `${many(answer.added)} `}to ${list.name}.` : `${one ? "It is" : "They are"} already in ${list.name}.`); else setNote(LOST);
  };
  return <>
    <div className="max-h-56 overflow-y-auto">{is?.playlists.map((l) => <button key={l.id} className="choice" onClick={() => void put(l)}><span className="truncate flex-1">{l.name}</span><span className="soft text-sm">{l.songs}</span></button>)}</div>
    <div className="px-3"><NewPlaylist songs={ids} onMade={(made) => onDone(`Added ${one ? "" : `${many(ids.length)} `}to ${made.name}.`)} />
      {note && <p role="alert" className="text-sm" style={{ color: "var(--lamp)" }}>{note}</p>}</div>
  </>;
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
