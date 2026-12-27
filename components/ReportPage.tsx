"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { besideIn, countOf, marked, type Beside } from "../lib/fix.ts";
import type { Fix } from "../lib/fixes.ts";
import { lyricsPage } from "../lib/pages.ts";
import type { Song } from "../lib/songs.ts";
import { opens } from "./drafts.ts";
import { Icon } from "./Icon.tsx";
import { ask } from "./kept.ts";
import { LATER, LOST, Quote, says, sendAnswer, when } from "./Reports.tsx";
import { Resting } from "./Resting.tsx";
import { Cover, Go } from "./Songs.tsx";
import type { Player } from "./usePlayer.ts";
import { useNow } from "./Words.tsx";

type Props = { id: string; player: Player; go: (path: string) => void; onWritten: () => void };
/** One report: the lyrics as they are now on the left, and as they would be after a yes on the right (D165). A press on a line plays it. */
export function ReportPage({ id, player, go, onWritten }: Props) {
  const [fix, setFix] = useState<Fix | null>(), [every, setEvery] = useState(false), [note, setNote] = useState<string | null>(null), [busy, setBusy] = useState(false), pending = useRef<number | null>(null);
  useEffect(() => {
    let still = true, again: ReturnType<typeof setTimeout>;
    const look = () => void ask<{ fixes: Fix[] }>("/api/fixes").then((a) => { if (!still) return; if (!a) again = setTimeout(look, 4000); else setFix(a.fixes.find((f) => f.id === id && f.state === "waiting" && f.raw) ?? null); });
    look();
    return () => { still = false; clearTimeout(again); };
  }, [id]);
  const rows = useMemo(() => (fix?.raw ? besideIn(fix.was, fix.raw) : []), [fix]), other = rows.filter((r) => !r.same), shown = every ? rows : other;

  // ---- the song beside it
  const here = !!fix && player.song?.id === fix.song, { heard, seek, toggle, pick, playing, length } = player;
  const sung = useMemo(() => rows.filter((r) => r.at !== null).map((r) => ({ time: r.at!, row: r })), [rows]), at = useNow(here ? sung : null, heard, 0), now = here ? sung[at]?.row : undefined;
  useEffect(() => { if (here && length && pending.current !== null) { seek(pending.current); pending.current = null; } }, [here, length, seek]);
  const playFrom = async (time: number) => {
    if (here) { seek(time); if (!playing) void toggle(); return; }
    const song = await ask<Song>(`/api/songs/${fix!.song}`);
    if (song) { pending.current = time; pick(song, { songs: [song], next: null, playlist: null }); } else setNote(LOST);
  };
  const answer = async (is: "yes" | "done" | "no") => {
    setBusy(true);
    const got = await sendAnswer(id, is);
    if (got.fixes) { if (is === "yes") onWritten(); go("/reports"); } else { setBusy(false); setNote(got.error ?? LOST); }
  };

  return <section className="page" data-on="true" aria-label="A report"><div className="sheet report-page">
    <Go to="/reports" go={go} className="quiet inline-flex items-center gap-2"><Icon name="back" size={18} />Reports</Go>
    {fix === undefined && <Resting rows={6} />}
    {fix === null && <p className="soft py-3">This one does not wait for you any more.</p>}
    {fix && <>
      <header className="report-of"><Cover song={{ id: fix.song, cover: fix.cover }} size={64} /><div className="min-w-0"><h1 className="line-title">{fix.title}</h1><p className="soft truncate">{fix.artist}</p></div></header>
      <p><span className="soft">{fix.who} {fix.kind === "words" ? "suggests this:" : "says:"}</span> {fix.kind === "report" && says(fix)}</p>
      <Quote of={fix} />
      {fix.late && <p style={{ color: "var(--lamp)" }}>{LATER}</p>}
      <div className="tabs" role="tablist" aria-label="Which lines are shown">
        {([[false, "What changes", other.length], [true, "All lines", rows.length]] as const).map(([is, name, many]) => <button key={name} role="tab" aria-selected={every === is} onClick={() => setEvery(is)}>{name}<span>{many}</span></button>)}
      </div>
      <table className="beside">
        <caption className="sr-only">{countOf(fix.changes)}. Press a time to hear that line.</caption>
        <thead><tr><th scope="col"><span className="sr-only">When</span></th><th scope="col">Now</th><th scope="col">After a yes</th></tr></thead>
        <tbody>{shown.map((r, i) => <Line key={i} of={r} now={r === now} onPlay={playFrom} />)}</tbody>
      </table>
      <div className="answers">
        {note && <p role="status" style={{ color: "var(--lamp)" }}>{note}</p>}
        <div className="line-more">
          <button className="switch strong" disabled={busy} onClick={() => void answer("yes")}>Yes, use them</button>
          <Go to={lyricsPage(fix.song)} className="switch grid place-items-center" go={(to) => { opens.set(fix.song, { at: fix.changes[0]?.at ?? undefined, fix: { id: fix.id, raw: fix.raw, who: fix.kind === "words" ? fix.who : "Housetune" } }); go(to); }}>Listen and edit</Go>
          {fix.kind === "report" && <button className="quiet" disabled={busy} onClick={() => void answer("done")}>It is put right</button>}
          <button className="quiet" disabled={busy} onClick={() => void answer("no")}>Leave it as it is</button>
        </div>
      </div>
    </>}
  </div></section>;
}

/** What is different in a line stands out on both sides; a line that is only on one side leaves the other empty. */
function Line({ of: r, now, onPlay }: { of: Beside; now: boolean; onPlay: (at: number) => Promise<void> }) {
  const [was, is] = r.was !== null && r.now !== null && !r.same && r.by === undefined ? marked(r.was, r.now) : [r.was === null ? [] : [[r.was, r.now === null]], r.now === null ? [] : [[r.now, r.was === null]]] as ReturnType<typeof marked>;
  return <tr data-same={r.same} data-now={now}>
    <th scope="row">{r.at !== null && <button onClick={() => void onPlay(r.at!)} aria-label={`Play from ${when(r.at)}`}>{when(r.at)}</button>}</th>
    <td>{was.map(([text, other], i) => (other ? <del key={i}>{text}</del> : text))}</td>
    <td>{is.map(([text, other], i) => (other ? <ins key={i}>{text}</ins> : text))}{r.by !== undefined && <span className="soft block text-sm">{Math.abs(r.by).toFixed(1)} s {r.by > 0 ? "later" : "earlier"}</span>}</td>
  </tr>;
}
