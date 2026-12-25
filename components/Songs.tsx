"use client";
import type { MouseEvent, ReactNode } from "react";
import type { Song } from "../lib/songs.ts";
import { Icon } from "./Icon.tsx";
import { clock } from "./kept.ts";
import type { OpenMenu } from "./SongMenu.tsx";
import { useHold } from "./useTouch.ts";

/** A song's cover as a small picture, or a quiet square of its own when it has none. */
export const Cover = ({ song, size }: { song: Pick<Song, "id" | "cover">; size: number }) => (song.cover
  ? <img src={`/api/songs/${song.id}/cover?small`} alt="" width={size} height={size} loading="lazy" decoding="async" className="cover" style={{ width: size, height: size }} />
  : <span className="cover" style={{ width: size, height: size }}><Icon name="note" size={size * 0.45} /></span>);

/** Songs that can also be watched say so. */
export const HasVideo = ({ song }: { song: Pick<Song, "video"> }) => (song.video ? <span className="has">Video</span> : null);

type Row = { song: Song; current: boolean; playing: boolean; onPick: () => void; onMenu?: OpenMenu; /** What a finger that stays on it does, in place of the menu. */ onHold?: () => void; under?: ReactNode; /** A box to tick in place of a song to play. */ tick?: { on: boolean; press: (e: MouseEvent) => void }; children?: ReactNode };

/** One song in a list: the wide part plays it, and what else can be done with it stands beside. */
export function SongRow({ song, current, playing, onPick, onMenu, onHold, under, tick, children }: Row) {
  const hold = useHold((at) => onMenu?.(song, at), onHold);
  return <div className="row" data-now={current} data-ticked={tick?.on} {...((onMenu || onHold) && hold)}>
    <button className="pick" role={tick && "checkbox"} aria-checked={tick?.on} aria-current={current} onClick={tick ? tick.press : onPick}>
      <span className="relative">
        <Cover song={song} size={44} />
        {tick ? <span className="tick" data-on={tick.on}>{tick.on && <Icon name="check" size={20} />}</span> : current && <span className="over"><Icon name={playing ? "pause" : "play"} size={20} /></span>}
      </span>
      <span className="min-w-0">
        <span className="block truncate font-semibold">{song.title}</span>
        <span className="soft flex items-center gap-2 text-sm"><HasVideo song={song} /><span className="truncate">{song.artist || "Unknown artist"}</span></span>
        {under}
      </span>
      <span className="album soft truncate text-sm">{song.album}</span>
      <span className="length soft tabular-nums text-sm">{clock(song.duration)}</span>
    </button>
    <span className="flex">{children}
      {onMenu && <button className="key" aria-label={`What to do with ${song.title}`} title="More" onClick={(e) => onMenu(song, e.currentTarget)}><Icon name="menu" size={20} /></button>}</span>
  </div>;
}

/** A link to one of Housetune's pages that leaves the song playing. */
export const Go = ({ to, go, className, children, ...more }: { to: string; go: (path: string) => void; className?: string; children: ReactNode; title?: string; "aria-current"?: "page" }) => (
  <a href={to} className={className} {...more} onClick={(e: MouseEvent) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
    e.preventDefault(); go(to);
  }}>{children}</a>
);
