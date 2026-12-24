"use client";
import type { RefObject } from "react";
import type { Background } from "../lib/settings.ts";
import type { Song } from "../lib/songs.ts";
import { Icon } from "./Icon.tsx";
import { Water } from "./Water.tsx";

type Props = { background: Background; song: Pick<Song, "id" | "cover"> | null; sleeve: boolean; picture?: RefObject<HTMLImageElement | null> } & Parameters<typeof Water>[0];

/** What is behind the words when there is no video. `sleeve` shows the cover itself too, where the words leave room. */
export function Backdrop({ background, song, sleeve, picture, ...water }: Props) {
  if (background === "fluid") return <><div className="still" /><Water {...water} /></>;
  if (background !== "cover" || !song?.cover) return <><div className="still" />{background === "cover" && song && sleeve && <span className="sleeve none" aria-hidden="true"><Icon name="note" size={96} /></span>}</>;
  return (
    <div className="backdrop" key={song.id} aria-hidden="true">
      <img ref={picture} className="far" src={`/api/songs/${song.id}/cover`} alt="" />
      {sleeve && <img className="sleeve" src={`/api/songs/${song.id}/cover`} alt="" />}
    </div>
  );
}
