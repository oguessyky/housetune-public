"use client";
import { useCallback, useEffect, useState } from "react";
import { sayTime } from "../lib/edit-lines.ts";
import { countOf, sayPart, WHAT } from "../lib/fix.ts";
import type { Fix } from "../lib/fixes.ts";
import { lyricsPage, reportPage } from "../lib/pages.ts";
import { opens } from "./drafts.ts";
import { ask, call } from "./kept.ts";
import { Resting } from "./Resting.tsx";
import { Cover, Go } from "./Songs.tsx";

export const LOST = "That did not work. Is Housetune still running?", LATER = "The lyrics were changed since. A yes puts these in their place.", when = (at: number) => sayTime(at).replace(/\.\d+$/, "");
const ANSWER = { taken: "put right", refused: "left as it was", waiting: "" };

export const HEARD = { found: "Housetune listened to it again, and would change this.", same: "Housetune listened to it again, and found nothing else.", own: "These words are your own, or from the song’s file, so Housetune left them alone.", failed: "Housetune could not check it again." };

/** Who says what, and which parts the admin picked besides (D171). */
export const Says = ({ of: f }: { of: Fix }) => {
  const parts = f.parts?.map(sayPart).join(", ");
  return f.who === null ? <p><span className="soft">You picked:</span> {parts}</p>
    : <p><span className="soft">{f.who} {f.kind === "words" ? "suggests:" : "says:"}</span> {f.kind === "words" ? countOf(f.changes) : WHAT[f.what!]}{f.kind === "report" && f.at !== null && `, at ${when(f.at)}`}{parts && <span className="block"><span className="soft">You picked too:</span> {parts}</span>}</p>;
};
const Song = ({ of }: { of: Fix }) => <header><Cover song={{ id: of.song, cover: of.cover }} size={48} /><p className="min-w-0"><b className="block truncate">{of.title}</b><span className="soft block truncate text-sm">{of.artist}</span></p></header>;

/** The line it is about, and what they wrote. */
export const Quote = ({ of: f }: { of: Fix }) => (f.kind === "report" && (f.part || f.said) ? <blockquote>{f.part && <span className="block">{f.part}</span>}{f.said && <span className="soft block">“{f.said}”</span>}</blockquote> : null);
export const sendAnswer = (id: string, answer: "yes" | "done" | "no") => call(`/api/fixes/${id}`, { method: "POST", body: JSON.stringify({ answer }) }).then((r) => r.json() as Promise<{ fixes?: Fix[]; error?: string }>).catch((): { fixes?: Fix[]; error?: string } => ({}));

/** Lyrics that invited people suggest, and what they say is wrong, for the admin to answer (D145). What is said to be wrong is listened to again first (D161). */
export function Reports({ go }: { go: (path: string) => void }) {
  const [all, setAll] = useState<Fix[] | null>(null), [note, setNote] = useState<string | null>(null);
  const look = useCallback(() => void ask<{ fixes: Fix[] }>("/api/fixes").then((a) => { if (a) setAll(a.fixes); }), []);
  useEffect(() => { look(); const again = setInterval(look, 20_000); return () => clearInterval(again); }, [look]);
  const answer = async (fix: Fix, is: "done" | "no") => {
    const got = await sendAnswer(fix.id, is);
    if (got.fixes) { setAll(got.fixes); setNote(null); } else { setNote(got.error ?? LOST); look(); }
  };
  const waiting = all?.filter((f) => f.state === "waiting" && !f.busy) ?? [], busy = all?.filter((f) => f.busy) ?? [], answered = all?.filter((f) => f.state !== "waiting") ?? [];
  return <section className="page" data-on="true" aria-label="Reports"><div className="sheet">
    <header className="head"><h1>Reports</h1></header>
    <p className="soft pb-3">What people say about the lyrics. Housetune listens to it again first, and tells you what it found.</p>
    {!all && <Resting rows={3} />}
    {all && <div className="reports">
    <h2>For you to answer{waiting.length > 0 && ` (${waiting.length})`}</h2>
    {note && <p role="status" style={{ color: "var(--lamp)" }}>{note}</p>}
    {!waiting.length && <p className="soft">Nothing waits for you.</p>}
    <ul className="cards">{waiting.map((f) => <li key={f.id} className="card" data-opens={!!f.raw} aria-label={`${f.title}, from ${f.who ?? "you"}`}>
      <Song of={f} />
      <Says of={f} />
      <Quote of={f} />
      {f.kind === "report" && f.checked && <p>{f.checked === "same" && f.reads ? "It was put right since. It reads now:" : HEARD[f.checked]}</p>}
      {f.checked === "same" && f.reads && <blockquote>{f.reads}</blockquote>}
      {f.kind === "report" && f.hears && !f.raw && !f.reads && <p className="soft text-sm">Heard there: {f.hears}</p>}
      {f.raw ? <><p className="soft text-sm">{f.kind === "report" && `${countOf(f.changes)}. `}{f.changes[0] && `First: ${f.changes[0].now ?? f.changes[0].was}`}</p>
        <div className="line-more"><Go to={reportPage(f.id)} go={go} className="switch strong grid place-items-center opens">See the changes</Go></div></>
      : <div className="line-more">
        <Go to={lyricsPage(f.song)} className="switch grid place-items-center" go={(to) => { opens.set(f.song, { at: f.at ?? undefined, fix: { id: f.id, raw: null, who: f.who ?? "You" } }); go(to); }}>Open that part</Go>
        {f.kind === "report" && <Go to={reportPage(f.id)} go={go} className="quiet grid place-items-center">Check another part</Go>}
        <button className="quiet" onClick={() => void answer(f, "done")}>It is put right</button>
        <button className="quiet" onClick={() => void answer(f, "no")}>Leave it as it is</button>
      </div>}
    </li>)}</ul>
    {busy.length > 0 && <><h2>Listened to again first ({busy.length})</h2>
      <p className="soft pb-3">These come to you once Housetune is done with them.</p>
      <ul className="cards">{busy.map((f) => <li key={f.id} className="card" aria-label={`${f.title}, from ${f.who ?? "you"}`}><Song of={f} /><Says of={f} /></li>)}</ul></>}
    {answered.length > 0 && <details className="named"><summary>Answered ({answered.length})</summary><ol>{answered.map((f) => <li key={f.id}><span>{f.title}</span> <span className="soft">from {f.who ?? "you"}: {ANSWER[f.state]}</span></li>)}</ol></details>}
    </div>}
  </div></section>;
}
