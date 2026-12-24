"use client";
import { useCallback, useEffect, useState } from "react";
import type { Theirs } from "../lib/share-link.ts";
import type { Song } from "../lib/songs.ts";
import { Icon } from "./Icon.tsx";
import { ask } from "./kept.ts";
import { send } from "./Playlists.tsx";

/** Whether the people who were invited hear a song, and where. */
export function useHeard(song: Song, on = true) {
  const [is, setIs] = useState<Theirs | null>(null), [known, setKnown] = useState(false), at = `/api/songs/${song.id}/shared`;
  useEffect(() => {
    let still = true;
    if (on) void ask<Theirs>(at).then((a) => { if (still) { setIs(a); setKnown(true); } });
    return () => { still = false; };
  }, [at, on]);
  const change = useCallback((shared: boolean) => {
    const to = (shared: boolean) => setIs((s) => s && { ...s, shared });
    to(shared);
    void send(at, "PUT", { shared }).then((ok) => { if (!ok) to(!shared); });
  }, [at]);
  return { is, known, change };
}
export const Heard = ({ of: { is, change } }: { of: ReturnType<typeof useHeard> }) => <label className="choice"><Icon name="people" size={20} /><span className="flex-1">Invited people hear it</span>
  <input type="checkbox" className="onoff" role="switch" checked={!!is?.shared} disabled={!is} onChange={(e) => change(e.target.checked)} /></label>;
