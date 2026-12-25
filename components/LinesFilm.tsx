"use client";
import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon.tsx";
import type { Player } from "./usePlayer.ts";

type Props = { id: string; player: Player; here: boolean; /** The line that is sung now, or the one that is worked on. */ line: string; /** Where that line starts, shown while the song rests. */ at: number | null; onPlay: (from: number) => void };
const OFF = 0.25;          // seconds the picture may be away from the sound

/** The song's video beside its lines (D144): what is written there can be read off it, and a line is seen on it as it is sung. The sound is the player's, so this has none. */
export function LinesFilm({ id, player, here, line, at, onPlay }: Props) {
  const film = useRef<HTMLVideoElement>(null), [gone, setGone] = useState(false), { heard } = player, playing = here && player.playing;
  useEffect(() => {
    const el = film.current;
    if (!el) return;
    if (!playing) { el.pause(); return; }
    const step = () => { const to = heard(); if (Math.abs(el.currentTime - to) > OFF && el.readyState > 0) el.currentTime = to; if (el.paused) void el.play().catch(() => { /* it stands still then, in the right place */ }); };
    step();
    const each = setInterval(step, 500);
    return () => clearInterval(each);
  }, [playing, heard]);
  const rest = () => { const el = film.current; if (el && !playing) el.currentTime = at ?? (here ? heard() : 0); };
  useEffect(rest, [at, playing, here, heard]);
  if (gone) return null;
  return <div className="lines-film">
    <video ref={film} src={`/api/songs/${id}/video`} muted playsInline preload="auto" disablePictureInPicture tabIndex={-1} aria-hidden="true" onLoadedMetadata={rest} onError={() => setGone(true)} />
    <p className="lines-shown" aria-hidden="true">{line}</p>
    <button className="key" aria-label={playing ? "Pause" : "Play"} title={playing ? "Pause" : "Play"} onClick={() => { if (here) void player.toggle(); else onPlay(at ?? 0); }}><Icon name={playing ? "pause" : "play"} /></button>
  </div>;
}
