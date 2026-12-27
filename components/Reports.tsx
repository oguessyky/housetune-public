"use client";
import { useCallback, useEffect, useState } from "react";
import { sayTime } from "../lib/edit-lines.ts";
import { countOf, WHAT, type Change } from "../lib/fix.ts";
import type { Fix } from "../lib/fixes.ts";
import { lyricsPage } from "../lib/pages.ts";
import { opens } from "./drafts.ts";
import { ask, call } from "./kept.ts";
import { Resting } from "./Resting.tsx";
import { Cover, Go } from "./Songs.tsx";

const LOST = "That did not work. Is Housetune still running?", when = (at: number) => sayTime(at).replace(/\.\d+$/, "");
const ANSWER = { taken: "put right", refused: "left as it was", waiting: "" };

const HEARD = { found: "Housetune listened to it again, and would change this:", same: "Housetune listened to it again, and found nothing else.", own: "These words are your own, or from the song’s file, so Housetune left them alone.", failed: "Housetune could not listen to it again." };

const says = (f: Fix) => <>{WHAT[f.what!]}{f.at !== null && `, at ${when(f.at)}`}</>;
const Song = ({ of }: { of: Fix }) => <header><Cover song={{ id: of.song, cover: of.cover }} size={48} /><p className="min-w-0"><b className="block truncate">{of.title}</b><span className="soft block truncate text-sm">{of.artist}</span></p></header>;

/** Lyrics that invited people suggest, and what they say is wrong, for the admin to answer (D145). What is said to be wrong is listened to again first (D161). */
export function Reports({ go, onWritten }: { go: (path: string) => void; onWritten: () => void }) {
  const [all, setAll] = useState<Fix[] | null>(null), [note, setNote] = useState<string | null>(null);
  const look = useCallback(() => void ask<{ fixes: Fix[] }>("/api/fixes").then((a) => { if (a) setAll(a.fixes); }), []);
  useEffect(() => { look(); const again = setInterval(look, 20_000); return () => clearInterval(again); }, [look]);
  const answer = async (fix: Fix, is: "yes" | "done" | "no") => {
    const got = await call(`/api/fixes/${fix.id}`, { method: "POST", body: JSON.stringify({ answer: is }) }).then((r) => r.json() as Promise<{ fixes?: Fix[]; error?: string }>).catch(() => null);
    if (got?.fixes) { setAll(got.fixes); setNote(is === "yes" ? `Everybody sees them now, in ${fix.title}.` : null); if (is === "yes") onWritten(); } else { setNote(got?.error ?? LOST); look(); }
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
    <ul className="cards">{waiting.map((f) => <li key={f.id} className="card" aria-label={`${f.title}, from ${f.who}`}>
      <Song of={f} />
      <p><span className="soft">{f.who} {f.kind === "words" ? "suggests:" : "says:"}</span> {f.kind === "words" ? countOf(f.changes) : says(f)}</p>
      {f.kind === "report" && (f.part || f.said) && <blockquote>{f.part && <span className="block">{f.part}</span>}{f.said && <span className="soft block">“{f.said}”</span>}</blockquote>}
      {f.kind === "report" && f.checked && <p>{HEARD[f.checked]}</p>}
      {f.kind === "report" && f.hears && f.checked !== "found" && <p className="soft text-sm">Heard there: {f.hears}</p>}
      {f.late && <p className="text-sm" style={{ color: "var(--lamp)" }}>The lyrics were changed since. A yes puts these in their place.</p>}
      {f.changes.length > 0 && <Changes of={f.changes} />}
      <div className="line-more">
        {f.changes.length > 0 && <button className="switch strong" onClick={() => void answer(f, "yes")}>Yes, use them</button>}
        <Go to={lyricsPage(f.song)} className="switch grid place-items-center" go={(to) => { opens.set(f.song, f.kind === "words" ? { at: f.changes[0]?.at ?? undefined, fix: { id: f.id, raw: f.raw, who: f.who } } : { at: f.at ?? undefined, fix: { id: f.id, raw: null, who: f.who } }); go(to); }}>{f.kind === "words" ? "Listen and edit" : "Open that part"}</Go>
        {f.kind === "report" && <button className="quiet" onClick={() => void answer(f, "done")}>It is put right</button>}
        <button className="quiet" onClick={() => void answer(f, "no")}>Leave it as it is</button>
      </div>
    </li>)}</ul>
    {busy.length > 0 && <><h2>Listened to again first ({busy.length})</h2>
      <p className="soft pb-3">These come to you once Housetune is done with them.</p>
      <ul className="cards">{busy.map((f) => <li key={f.id} className="card" aria-label={`${f.title}, from ${f.who}`}><Song of={f} /><p><span className="soft">{f.who} says:</span> {says(f)}</p></li>)}</ul></>}
    {answered.length > 0 && <details className="named"><summary>Answered ({answered.length})</summary><ol>{answered.map((f) => <li key={f.id}><span>{f.title}</span> <span className="soft">from {f.who}: {ANSWER[f.state]}</span></li>)}</ol></details>}
    </div>}
  </div></section>;
}

const SHOWN = 6;
/** Line by line what would be different: what was, and what it would be. */
function Changes({ of }: { of: Change[] }) {
  const [all, setAll] = useState(false), shown = all ? of : of.slice(0, SHOWN);
  return <><ol className="changes">{shown.map((c, i) => <li key={i}><span className="soft">{c.at === null ? "" : when(c.at)}</span>
    <span className="min-w-0">{c.by !== undefined ? <>{c.now} <span className="soft">{Math.abs(c.by).toFixed(1)} s {c.by > 0 ? "later" : "earlier"}</span></> : <>{c.was !== null && <del>{c.was}</del>}{c.now !== null && <ins>{c.now}</ins>}</>}</span></li>)}</ol>
    {of.length > shown.length && <button className="quiet" onClick={() => setAll(true)}>Show all {of.length}</button>}</>;
}
