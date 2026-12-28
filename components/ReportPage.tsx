"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { besideIn, countOf, linesIn, marked, startOf, withBefore, type Beside } from "../lib/fix.ts";
import type { Fix } from "../lib/fixes.ts";
import { lyricsPage } from "../lib/pages.ts";
import type { Song } from "../lib/songs.ts";
import { opens } from "./drafts.ts";
import { Icon } from "./Icon.tsx";
import { ask } from "./kept.ts";
import { LinesFilm } from "./LinesFilm.tsx";
import { PartAgain } from "./PartAgain.tsx";
import { HEARD, LATER, LOST, Quote, Says, sendAnswer, when } from "./Reports.tsx";
import { Resting } from "./Resting.tsx";
import { Cover, Go } from "./Songs.tsx";
import type { Player } from "./usePlayer.ts";
import { useNow } from "./Words.tsx";

type Props = { id: string; player: Player; go: (path: string) => void; onWritten: () => void };
/** One report: the lyrics as they are now on the left, and as they would be after a yes on the right (D165). Each change has the two lines before it, a press on it plays them first, and the song's video stands beside them (D170). Another part can be listened to again from here, and the page waits for what is found (D171). */
export function ReportPage({ id, player, go, onWritten }: Props) {
  const [fix, setFix] = useState<Fix | null>(), [song, setSong] = useState<Song | null>(null), [every, setEvery] = useState(false), [note, setNote] = useState<string | null>(null), [busy, setBusy] = useState(false), [picking, setPicking] = useState(false), [turn, setTurn] = useState(0), pending = useRef<number | null>(null);
  useEffect(() => {
    let still = true, again: ReturnType<typeof setTimeout>;
    const look = () => void ask<{ fixes: Fix[] }>("/api/fixes").then((a) => { if (!still) return; const got = a?.fixes.find((f) => f.id === id && f.state === "waiting") ?? null; if (a) setFix((was) => (was && got && JSON.stringify(was) === JSON.stringify(got) ? was : got)); if (!a || got?.busy) again = setTimeout(look, 4000); });
    look();
    return () => { still = false; clearTimeout(again); };
  }, [id, turn]);
  const rows = useMemo(() => (fix?.raw ? besideIn(fix.was, fix.raw) : []), [fix]), other = rows.filter((r) => !r.same), parts = useMemo(() => withBefore(rows), [rows]), shown = every ? [rows] : parts;
  const lines = useMemo(() => linesIn(fix?.raw ?? fix?.was ?? null).filter((l) => l.time >= 0), [fix]);

  // ---- the song beside it
  const of = fix?.song;
  useEffect(() => { let still = true; if (of) void ask<Song>(`/api/songs/${of}`).then((s) => { if (still) setSong(s ?? null); }); return () => { still = false; }; }, [of]);
  const here = !!fix && player.song?.id === fix.song, { heard, seek, toggle, pick, playing, length } = player;
  const sung = useMemo(() => rows.filter((r) => r.at !== null).map((r) => ({ time: r.at!, row: r })), [rows]), at = useNow(here ? sung : null, heard, 0), now = here ? sung[at]?.row : undefined, line = useNow(here && picking ? lines : null, heard, 0);
  useEffect(() => { if (here && length && pending.current !== null) { seek(pending.current); pending.current = null; } }, [here, length, seek]);
  const playFrom = async (time: number) => {
    if (here) { seek(time); if (!playing) void toggle(); return; }
    const its = song ?? await ask<Song>(`/api/songs/${fix!.song}`);
    if (its) { pending.current = time; pick(its, { songs: [its], next: null, playlist: null }); } else setNote(LOST);
  };
  const answer = async (is: "yes" | "done" | "no") => {
    setBusy(true);
    const got = await sendAnswer(id, is);
    if (got.fixes) { if (is === "yes") onWritten(); go("/reports"); } else { setBusy(false); setNote(got.error ?? LOST); }
  };

  return <section className="page" data-on="true" aria-label="A report"><div className="sheet report-page" data-film={!!song?.video}>
    <div className="report-head">
    <Go to="/reports" go={go} className="quiet inline-flex items-center gap-2"><Icon name="back" size={18} />Reports</Go>
    {fix === undefined && <Resting rows={6} />}
    {fix === null && <p className="soft py-3">This one does not wait for you any more.</p>}
    {fix && <>
      <header className="report-of"><Cover song={{ id: fix.song, cover: fix.cover }} size={64} /><div className="min-w-0"><h1 className="line-title">{fix.title}</h1><p className="soft truncate">{fix.artist}</p></div></header>
      <Says of={fix} />
      <Quote of={fix} />
      {fix.late && <p style={{ color: "var(--lamp)" }}>{LATER}</p>}
    </>}
    </div>
    {fix && song?.video && <LinesFilm id={song.id} player={player} here={here} line="" at={here ? null : other[0] ? startOf(rows, other[0]) : fix.at} onPlay={playFrom} />}
    {fix?.busy && <div className="report-body"><p role="status">Housetune listens to it again. This takes a few minutes, and what it finds comes up here by itself.</p></div>}
    {fix && !fix.busy && picking && <div className="report-body"><PartAgain lines={lines} near={here ? heard() : other[0]?.at ?? fix.at} now={lines[line]?.time ?? null} onPlay={(at) => void playFrom(at)} to={`/api/fixes/${id}`} onSent={() => { setPicking(false); setTurn((n) => n + 1); }} onClose={() => setPicking(false)} /></div>}
    {fix && !fix.busy && !picking && <div className="report-body">
      {!fix.raw && <p>{fix.checked ? HEARD[fix.checked] : "Nobody listened to it again yet."}</p>}
      {fix.raw && <>
      <div className="tabs" role="tablist" aria-label="Which lines are shown">
        {([[false, "What changes", other.length], [true, "All lines", rows.length]] as const).map(([is, name, many]) => <button key={name} role="tab" aria-selected={every === is} onClick={() => setEvery(is)}>{name}<span>{many}</span></button>)}
      </div>
      <table className="beside">
        <caption className="sr-only">{countOf(fix.changes)}. Press a time to hear it. A line that changes is played with the two before it.</caption>
        <thead><tr><th scope="col"><span className="sr-only">When</span></th><th scope="col">Now</th><th scope="col">After a yes</th></tr></thead>
        {shown.map((part, p) => <tbody key={p}>{part.map((r, i) => <Line key={i} of={r} from={startOf(rows, r)} now={r === now} onPlay={playFrom} />)}</tbody>)}
      </table></>}
      <div className="answers">
        {note && <p role="status" style={{ color: "var(--lamp)" }}>{note}</p>}
        <div className="line-more">
          {fix.raw && <button className="switch strong" disabled={busy} onClick={() => void answer("yes")}>Yes, use them</button>}
          <Go to={lyricsPage(fix.song)} className="switch grid place-items-center" go={(to) => { opens.set(fix.song, { at: fix.changes[0]?.at ?? fix.at ?? undefined, fix: { id: fix.id, raw: fix.raw, who: fix.raw && fix.kind === "report" ? "Housetune" : fix.who ?? "You" } }); go(to); }}>Listen and edit</Go>
          {fix.kind === "report" && lines.length > 0 && <button className="switch" disabled={busy} onClick={() => setPicking(true)}>Check another part</button>}
          {fix.kind === "report" && <button className="quiet" disabled={busy} onClick={() => void answer("done")}>It is put right</button>}
          <button className="quiet" disabled={busy} onClick={() => void answer("no")}>Leave it as it is</button>
        </div>
      </div>
    </div>}
  </div></section>;
}

/** What is different in a line stands out on both sides; a line that is only on one side leaves the other empty. */
function Line({ of: r, from, now, onPlay }: { of: Beside; from: number | null; now: boolean; onPlay: (at: number) => Promise<void> }) {
  const [was, is] = r.was !== null && r.now !== null && !r.same && r.by === undefined ? marked(r.was, r.now) : [r.was === null ? [] : [[r.was, r.now === null]], r.now === null ? [] : [[r.now, r.was === null]]] as ReturnType<typeof marked>;
  return <tr data-same={r.same} data-now={now}>
    <th scope="row">{r.at !== null && <button onClick={() => void onPlay(from!)} aria-label={`Play from ${when(from!)}`}>{when(r.at)}</button>}</th>
    <td>{was.map(([text, other], i) => (other ? <del key={i}>{text}</del> : text))}</td>
    <td>{is.map(([text, other], i) => (other ? <ins key={i}>{text}</ins> : text))}{r.by !== undefined && <span className="soft block text-sm">{Math.abs(r.by).toFixed(1)} s {r.by > 0 ? "later" : "earlier"}</span>}</td>
  </tr>;
}
