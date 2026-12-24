"use client";
import { useMemo, useState } from "react";
import type { Artist } from "../lib/artists.ts";
import { artistPage } from "../lib/pages.ts";
import type { Song } from "../lib/songs.ts";
import { Icon } from "./Icon.tsx";
import { long, many } from "./Playlists.tsx";
import { Resting } from "./Resting.tsx";
import { Cover, Go, SongRow } from "./Songs.tsx";
import type { OpenMenu } from "./SongMenu.tsx";
import { usePages, useRest, useWhole } from "./usePages.ts";
import type { Player } from "./usePlayer.ts";

const LOST = "Housetune does not answer just now. It is asked again by itself.";

export function Artists({ go, version }: { go: (path: string) => void; version: number }) {
  const [find, setFind] = useState(""), { rows: shown, next, end, failed, fresh } = usePages<Artist>("/api/artists", { q: find.trim() || null }, "artists", (a) => a.name, { version, wait: find ? 180 : 0 });
  return (
    <section className="page" data-on="true" aria-label="Artists">
      <div className="sheet">
        <header className="head"><h1>Artists</h1>
          <input className="search" type="search" placeholder="Find an artist" aria-label="Find an artist" value={find} onChange={(e) => setFind(e.target.value)} />
        </header>
        {!shown && !failed && <Resting square={56} />}
        {failed && !shown && <p className="soft py-4">{LOST}</p>}
        {fresh && !shown?.length && (find.trim() ? <p className="soft py-4">Nobody is called “{find}”.</p>
          : <p className="soft py-4 leading-relaxed">No artists yet. They are listed here once you <Go to="/import" go={go} className="underline">bring songs in</Go>.</p>)}
        <div className="people">
          {shown?.map((a) => (
            <Go key={a.name} to={artistPage(a.name)} go={go} className="row list">
              <Cover song={{ id: a.cover ?? "", cover: !!a.cover }} size={56} />
              <span className="min-w-0"><span className="block truncate font-semibold">{a.name}</span><span className="soft block truncate text-sm">{many(a.songs)}{a.albums > 0 && `, ${a.albums} ${a.albums === 1 ? "album" : "albums"}`}</span></span>
            </Go>
          ))}
        </div>
        {next && <div ref={end}><Resting rows={2} square={56} /></div>}
      </div>
    </section>
  );
}

type OneProps = { name: string; player: Player; go: (path: string) => void; onMenu: OpenMenu; version: number };

/** One artist: each album with its cover, then the songs that are on none. */
export function OneArtist({ name, player, go, onMenu, version }: OneProps) {
  const { list: found, failed } = useWhole<Song>(`/api/artists/${encodeURIComponent(name)}`, version), songs = failed === "gone" ? [] : found?.songs ?? null;
  useRest(player, `artist:${name}`, songs, !!found?.all);
  const note = failed === "gone" ? "No songs by this artist are here." : failed ? LOST : null;
  const albums = useMemo(() => {
    const by = new Map<string, Song[]>();
    for (const s of songs ?? []) by.set(s.album, [...(by.get(s.album) ?? []), s]);
    return [...by];
  }, [songs]);
  // after an album the rest of the artist follows, so the music does not stop
  const from = (song: Song) => player.play(song, list!), list = songs && { songs, next: null, playlist: `artist:${name}`, name };
  return (
    <section className="page" data-on="true" aria-label={name}>
      <div className="sheet">
        <Go to="/artists" go={go} className="quiet inline-block text-sm">All artists</Go>
        <header className="head">
          <h1 className="break-words">{name}</h1>
          {!!songs?.length && <div className="flex flex-wrap items-center gap-3">
            <button className="switch strong" onClick={() => { void player.setShuffle(false, songs); from(songs[0]); }}>Play</button>
            <button className="switch" disabled={!found?.all || songs.length < 2} onClick={() => { void player.setShuffle(true, songs); from(songs[Math.floor(Math.random() * songs.length)]); }}>Shuffle</button>
            <span className="soft text-sm">{many(found!.count)}{long(found!.length)}</span>
          </div>}
        </header>
        {!songs && !note && <Resting />}
        {note && <p role="alert" className="soft py-4">{note}</p>}
        {albums.map(([album, its]) => (
          <section key={album} className="record" aria-label={album || "Other songs"}>
            {album ? <header>
              <Cover song={its.find((s) => s.cover) ?? its[0]} size={96} />
              <div className="min-w-0"><h2 className="break-words">{album}</h2><p className="soft text-sm">{many(its.length)}{long(its.reduce((s, x) => s + (x.duration ?? 0), 0))}</p></div>
              <button className="key play" aria-label={`Play ${album}`} title="Play this album" onClick={() => { void player.setShuffle(false, its); from(its[0]); }}><Icon name="play" /></button>
            </header> : albums.length > 1 && <h2 className="py-2">Other songs</h2>}
            {its.map((song) => (
              <SongRow key={song.id} song={song} current={song.id === player.song?.id} playing={player.playing} onPick={() => player.pick(song, list!)} onMenu={onMenu} />
            ))}
          </section>
        ))}
        {found && !found.all && !failed && <Resting rows={2} />}
      </div>
    </section>
  );
}
