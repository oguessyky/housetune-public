"use client";
import { useCallback, useEffect, useState } from "react";
import { Fold } from "./Fold.tsx";
import { ask } from "./kept.ts";

type Sizes = { larger: boolean; large: number; ready: number; failed: number };
/** How large a video may be played, in the settings of the admin's side. */
export function Videos() {
  const [is, setIs] = useState<Sizes | null>(null), [busy, setBusy] = useState(false), waits = !!is && !is.larger && is.ready + is.failed < is.large;
  const look = useCallback(() => void ask<Sizes>("/api/videos").then((a) => { if (a) setIs(a); }), []);
  useEffect(() => { look(); const again = waits ? setInterval(look, 5000) : undefined; return () => clearInterval(again); }, [look, waits]);
  const turn = async (larger: boolean) => {
    setBusy(true); setIs({ ...is!, larger });
    const now = await ask<Sizes>("/api/videos", { method: "PATCH", body: JSON.stringify({ larger }) });
    if (now) setIs(now); else look();
    setBusy(false);
  };
  return is && (
    <Fold name="Videos" state={is.larger ? "As large as they are" : waits ? `Making ${is.large - is.ready - is.failed} smaller` : "Up to 720p"}>
      <p className="soft leading-relaxed">Larger videos you add are played from a copy at 720p, to use less data. Your own file stays as it is.</p>
      <label className="flex items-center gap-4 py-2"><span className="flex-1">Play larger videos as they are<span className="soft block text-sm">For everyone. It uses much more data, and some phones cannot play them.</span></span>
        <input type="checkbox" className="onoff" role="switch" checked={is.larger} disabled={busy} onChange={(e) => void turn(e.target.checked)} /></label>
      {!is.larger && is.large > 0 && <p role="status" className="soft text-sm">{waits ? `${is.ready} of ${is.large} smaller copies are ready. Until then the song plays without its video.` : `Larger videos that have their copy: ${is.ready} of ${is.large}.`}{is.failed > 0 && ` ${is.failed} could not be made smaller, and play without their video.`}</p>}
    </Fold>
  );
}
