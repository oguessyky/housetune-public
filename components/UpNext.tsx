"use client";
import { useRef, useState, type PointerEvent } from "react";
import { moveTo, upNext, type Entry } from "../lib/queue.ts";
import { Icon } from "./Icon.tsx";
import { NewPlaylist } from "./Playlists.tsx";
import { Cover, HasVideo } from "./Songs.tsx";
import type { PartyHere } from "./useParty.ts";
import type { Player } from "./usePlayer.ts";

const SHOWN = 100;

/** What plays after this song: what was added by hand first, then the rest of the list. */
export function UpNext({ player, party, onClose, onSaved }: { player: Player; party: Pick<PartyHere, "order" | "out">; onClose: () => void; onSaved?: () => void }) {
  const { queue } = player, list = upNext(queue), added = queue.added.length, own = queue.rest.filter((e) => !e.liked), liked = queue.rest.filter((e) => e.liked);
  const [held, setHeld] = useState<number | null>(null), [over, setOver] = useState<number | null>(null);
  const [saving, setSaving] = useState(false), [note, setNote] = useState<string | null>(null);
  const said = useRef<HTMLParagraphElement>(null);

  const put = (from: number, to: number) => {
    if (from === to || to < 0 || to >= list.length) return;
    if (said.current) said.current.textContent = `${list[from].song.title} is now number ${to + 1}`;
    player.shift(list[from].key, to);
    const wishes = upNext(moveTo(queue, list[from].key, to)).flatMap((e) => e.wish ?? []);
    if (wishes.length) party.order(wishes);
  };
  const under = (e: PointerEvent) => {
    const row = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-at]");
    return row ? Number(row.dataset.at) : null;
  };
  const row = (e: Entry, i: number) => (
    <div key={e.key} data-at={i} className="held row next" data-held={held === i} data-over={over === i && held !== null && held !== i ? (held > i ? "above" : "below") : undefined}>
      <button className="pick" onClick={() => player.jump(e.key)} title="Play this now">
        <Cover song={e.song} size={40} />
        <span className="min-w-0"><span className="block truncate font-semibold">{e.song.title}</span>
          <span className="soft flex items-center gap-2 text-sm"><HasVideo song={e.song} /><span className="truncate">{e.who ? `For ${e.who}` : e.song.artist || "Unknown artist"}</span></span></span>
      </button>
      <span className="flex">
        <button className="key grip" aria-label={`Move ${e.song.title}. Drag it, or use the up and down keys`} title="Drag to move"
          onKeyDown={(k) => { const by = { ArrowUp: -1, ArrowDown: 1 }[k.key]; if (by) { k.preventDefault(); put(i, i + by); } }}
          onPointerDown={(p) => { p.currentTarget.setPointerCapture(p.pointerId); setHeld(i); }} onPointerMove={(p) => { if (held !== null) setOver(under(p)); }}
          onPointerUp={(p) => { const to = under(p); if (held !== null && to !== null) put(held, to); setHeld(null); setOver(null); }} onPointerCancel={() => { setHeld(null); setOver(null); }}>
          <Icon name="grip" size={18} /></button>
        <button className="key" aria-label={`Take ${e.song.title} out`} title="Take out" onClick={() => { player.drop(e.key); if (e.wish) party.out(e.wish); }}><Icon name="close" size={18} /></button>
      </span>
    </div>
  );
  return (
    <aside className="upnext" aria-label="Up next">
      <header>
        <h2>Up next</h2>
        <button className="key" aria-label="Close up next" title="Close (Q)" onClick={onClose}><Icon name="close" size={20} /></button>
      </header>
      {added > 0 && <>
        <p className="part"><span>{queue.added.some((e) => e.wish) ? "At the party" : "Added by you"}</span>{queue.added.some((e) => !e.wish) && <button className="quiet" onClick={player.clear}>{queue.added.some((e) => e.wish) ? "Clear yours" : "Clear"}</button>}</p>
        {queue.added.map(row)}
      </>}
      {own.length > 0 && <>
        <p className="part"><span className="truncate">From {queue.name ?? "your music"}{player.shuffle ? ", shuffled" : ""}</span></p>
        {own.slice(0, SHOWN).map((e, i) => row(e, added + i))}
        {(own.length > SHOWN || (queue.next && !liked.length)) && <p className="soft text-sm py-3">More of it follows.</p>}
      </>}
      <label className="part keep"><span>Then songs you may like</span><input type="checkbox" className="onoff" role="switch" checked={player.onward} onChange={(e) => player.goOnward(e.target.checked)} /></label>
      {liked.slice(0, SHOWN).map((e, i) => row(e, added + own.length + i))}
      {!list.length && <p className="soft leading-relaxed py-2">Nothing after this song. Open the menu of any song, then choose Play next.</p>}
      {onSaved && list.length > 0 && (note ? <p role="status" className="py-3" style={{ color: "var(--lamp)" }}>{note}</p>
        : saving ? <NewPlaylist songs={[...new Set([...(queue.now ? [queue.now] : []), ...list].map((e) => e.song.id))]} onMade={(made) => { setNote(`Saved as ${made.name}.`); setSaving(false); onSaved(); setTimeout(() => setNote(null), 2500); }} />
        : <button className="quiet self-start" onClick={() => setSaving(true)}>Save as a playlist</button>)}
      <p ref={said} role="status" className="sr-only" />
    </aside>
  );
}
