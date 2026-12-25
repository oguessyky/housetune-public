"use client";
import { useEffect, useState, type RefObject } from "react";
import { withSearch } from "../lib/paging.ts";
import { ADMIN } from "../lib/side.ts";
import type { Song, Sort } from "../lib/songs.ts";
import { save, saved } from "./kept.ts";
import { Resting } from "./Resting.tsx";
import { Several, useSeveral } from "./Several.tsx";
import { Go, SongRow } from "./Songs.tsx";
import type { OpenMenu } from "./SongMenu.tsx";
import { usePages } from "./usePages.ts";
import type { Player } from "./usePlayer.ts";

type Props = { on: boolean; player: Player; version: number; finder: RefObject<HTMLInputElement | null>; go: (path: string) => void; onMenu: OpenMenu; onChanged: () => void; onRemoved: (id: string) => void };

/** All the music, with the search. It stays in place while other pages are open, so nothing is lost by looking elsewhere. */
export function Music({ on, player, version, finder, go, onMenu, onChanged, onRemoved }: Props) {
  const [search, setSearch] = useState(""), [sort, setSort] = useState<Sort | null>(null), several = useSeveral();
  useEffect(() => setSort(saved("sort") === "newest" ? "newest" : "artist"), []);
  const asked = { q: search || null, sort: sort ?? "artist" };
  const { rows, next, end, failed, fresh } = usePages<Song>("/api/songs", asked, "songs", (s) => s.id, { version, wait: search ? 180 : sort ? 0 : 30, on }), songs = rows ?? [];

  const order = (to: Sort) => { setSort(to); save("sort", to); };
  return (
    <section className="page" data-on={on} inert={!on} aria-label="Music">
      <div className="sheet">
        <header className="head">
          <h1>Music</h1>
          <input ref={finder} className="search" type="search" placeholder="Search by name or sound: gunjo, yueliang" aria-label="Search your music" title="Search (/)"
            value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") { setSearch(""); e.currentTarget.blur(); } }} />
          <div className="flex gap-4 text-sm" role="group" aria-label="Order">
            <button className="quiet" aria-pressed={sort === "artist"} onClick={() => order("artist")}>By artist</button>
            <button className="quiet" aria-pressed={sort === "newest"} onClick={() => order("newest")}>Newest first</button>
            {ADMIN && <button className="quiet ml-auto" aria-pressed={!!several.list} onClick={() => several.turn(!several.list)}>Select</button>}
          </div>
        </header>
        {songs.map((song) => (
          <SongRow key={song.id} song={song} current={song.id === player.song?.id} playing={player.playing}
            onPick={() => player.pick(song, { songs, next: next && withSearch("/api/songs", { ...asked, after: next }), playlist: null })} onMenu={several.list ? undefined : onMenu} onHold={ADMIN ? () => several.hold(song) : undefined}
            tick={several.list ? { on: several.list.some((s) => s.id === song.id), press: (e) => several.press(song, songs, e) } : undefined} />
        ))}
        {next && <div ref={end}><Resting rows={3} /></div>}
        {!songs.length && !fresh && !failed && <Resting />}
        {!songs.length && (fresh || failed) && (
          <p className="soft py-4 leading-relaxed">
            {failed ? "Your music could not be loaded. Housetune may still be starting; it will try again."
              : search ? `Nothing matches “${search}”.`
              : <>No songs yet. <Go to="/import" go={go} className="underline">Bring some in</Go>.</>}
          </p>
        )}
        {ADMIN && several.list && <Several list={several.list} player={player} onDone={() => several.turn(false)} onClear={() => several.turn(true)} onChanged={onChanged} onRemoved={onRemoved} />}
      </div>
    </section>
  );
}
