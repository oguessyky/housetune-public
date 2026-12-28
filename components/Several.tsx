"use client";
import { useCallback, useRef, useState, type ComponentProps, type MouseEvent } from "react";
import { ticked } from "../lib/several.ts";
import type { Song } from "../lib/songs.ts";
import { Icon } from "./Icon.tsx";
import { LOST, many, send } from "./Playlists.tsx";
import { Popup } from "./Popup.tsx";
import { Lists } from "./SongMenu.tsx";
import type { Player } from "./usePlayer.ts";

/** The songs that are ticked, in the order they were; null while songs are there to be played. */
export function useSeveral() {
  const [list, setList] = useState<Song[] | null>(null), last = useRef<string | null>(null);
  const press = useCallback((song: Song, shown: Song[], e: MouseEvent) => { const from = e.shiftKey ? last.current : null; last.current = song.id; setList((l) => ticked(l ?? [], song, shown, from)); }, []);
  /** A finger stayed on a song: it is ticked, and from then on the others can be too. */
  const hold = useCallback((song: Song) => { last.current = song.id; setList((l) => ticked(l ?? [], song, [], null)); }, []);
  const turn = useCallback((on: boolean) => { last.current = null; setList(on ? [] : null); }, []);
  return { list, press, hold, turn };
}

/** A button of the bar. A phone has room for its picture with a short word under it (D132). */
const Act = ({ icon, full, short, className = "", ...more }: { icon: ComponentProps<typeof Icon>["name"]; full: string; short: string } & ComponentProps<"button">) => (
  <button className={`switch act ${className}`} aria-label={full} {...more}><Icon name={icon} size={20} /><span className="full">{full}</span><span className="short">{short}</span></button>);

/** What can be done with all songs that are ticked (D117). It stays at the bottom of the page. */
export function Several({ list, player, onDone, onClear, onChanged, onRemoved }: { list: Song[]; player: Player; onDone: () => void; onClear: () => void; onChanged: () => void; onRemoved: (id: string) => void }) {
  const [at, setAt] = useState<HTMLElement | null>(null), [note, setNote] = useState<string | null>(null), [out, setOut] = useState<string[]>([]), [busy, setBusy] = useState(false), [sure, setSure] = useState(false), box = useRef<HTMLDivElement>(null);
  const said = (text: string) => { setNote(text); onClear(); };
  const remove = async () => {
    setBusy(true); setSure(false);
    const gone: string[] = [];
    for (const song of list) if (await send(`/api/songs/${song.id}`, "DELETE")) gone.push(song.id);
    setBusy(false); setOut(gone);
    for (const id of gone) onRemoved(id);
    if (gone.length === list.length) said(`Removed ${many(gone.length)}.`); else setNote(LOST);
  };
  const back = async () => { if (await send("/api/removed", "POST", { ids: out })) { setOut([]); onChanged(); setNote(out.length === 1 ? "It is back." : "They are back."); } else setNote(LOST); };
  const none = !list.length || busy, says = list.length ? `${list.length} ticked` : note ?? "Tick the songs you want";
  if (sure && !list.length) setSure(false);
  // asked first, with Keep where Remove was (D177)
  if (sure && list.length) return (
    <div className="several asks" role="group" aria-label="Remove the songs that are ticked?" onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setSure(false); } }}>
      <p className="font-semibold">Remove {many(list.length)}?</p><p className="soft text-sm">You can put {list.length === 1 ? "it" : "them"} back on Import.</p>
      <div className="flex gap-3 w-full"><button className="switch" onClick={() => void remove()}>Remove</button><button className="switch strong" autoFocus onClick={() => setSure(false)}>Keep {list.length === 1 ? "it" : "them"}</button></div>
    </div>);
  return (
    <div className="several" data-none={!list.length} data-lost={!!list.length && note === LOST} role="group" aria-label="With the songs that are ticked">
      <p role="status" className="font-semibold">{list.length && note === LOST ? note : says}</p>
      {!list.length && !!out.length && <button className="switch" onClick={() => void back()}>Undo</button>}
      <button className="quiet done ml-auto" onClick={onDone}>Done</button>
      <div className="acts">
        <Act icon="list" full="Add to a playlist" short="Playlist" className="strong" disabled={none} aria-haspopup="dialog" onClick={(e) => { setOut([]); setAt(e.currentTarget); }} />
        <Act icon="queue" full="Add to up next" short="Up next" disabled={none} onClick={() => { setOut([]); for (const song of list) player.add(song, false); said(`Added ${many(list.length)} to up next.`); }} />
        <Act icon="bin" full="Remove" short="Remove" disabled={none} onClick={() => setSure(true)} />
      </div>
      {at && <Popup at={at} name="Add to a playlist" box={box} onClose={() => setAt(null)}>
        <p className="font-semibold px-3 py-2">{many(list.length)}</p>
        <Lists songs={list} onDone={(text) => { onChanged(); said(text); box.current?.hidePopover(); }} />
      </Popup>}
    </div>
  );
}
