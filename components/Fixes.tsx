"use client";
import { useCallback, useEffect, useState } from "react";
import { sayTime } from "../lib/edit-lines.ts";
import { countOf, WHAT, type Change } from "../lib/fix.ts";
import type { Fix } from "../lib/fixes.ts";
import { lyricsPage } from "../lib/pages.ts";
import { opens } from "./drafts.ts";
import { ask, call } from "./kept.ts";
import { Go } from "./Songs.tsx";

const LOST = "That did not work. Is Housetune still running?", when = (at: number) => sayTime(at).replace(/\.\d+$/, "");
const ANSWER = { taken: "put right", refused: "left as it was", waiting: "" };

/** Lyrics that invited people suggest, and what they say is wrong, for the admin to answer (D145). */
export function Fixes({ go, onWritten }: { go: (path: string) => void; onWritten: () => void }) {
  const [all, setAll] = useState<Fix[] | null>(null), [note, setNote] = useState<string | null>(null);
  const look = useCallback(() => void ask<{ fixes: Fix[] }>("/api/fixes").then((a) => { if (a) setAll(a.fixes); }), []);
  useEffect(() => { look(); const again = setInterval(look, 20_000); return () => clearInterval(again); }, [look]);
  const answer = async (fix: Fix, is: "yes" | "done" | "no") => {
    const got = await call(`/api/fixes/${fix.id}`, { method: "POST", body: JSON.stringify({ answer: is }) }).then((r) => r.json() as Promise<{ fixes?: Fix[]; error?: string }>).catch(() => null);
    if (got?.fixes) { setAll(got.fixes); setNote(is === "yes" ? `Everybody sees them now, in ${fix.title}.` : null); if (is === "yes") onWritten(); } else { setNote(got?.error ?? LOST); look(); }
  };
  const waiting = all?.filter((f) => f.state === "waiting") ?? [], answered = all?.filter((f) => f.state !== "waiting") ?? [];
  if (!all?.length) return null;
  return <div className="options">
    <h2>Lyrics they sent in{waiting.length > 0 && ` (${waiting.length})`}</h2>
    {note && <p role="status" style={{ color: "var(--lamp)" }}>{note}</p>}
    {!waiting.length && <p className="soft">Nothing waits for you.</p>}
    {waiting.map((f) => <section key={f.id} className="fix" aria-label={`${f.title}, from ${f.who}`}>
      <p><b>{f.title}</b> <span className="soft">{f.artist}</span></p>
      <p className="soft text-sm">{f.who} {f.kind === "words" ? `suggests: ${countOf(f.changes)}` : <>says: {WHAT[f.what!]}{f.at !== null && `, at ${when(f.at)}`}</>}</p>
      {f.kind === "report" && (f.part || f.said) && <blockquote>{f.part && <span className="block">{f.part}</span>}{f.said && <span className="soft block">“{f.said}”</span>}</blockquote>}
      {f.late && <p className="text-sm" style={{ color: "var(--lamp)" }}>The lyrics were changed since. A yes puts these in their place.</p>}
      {f.changes.length > 0 && <Changes of={f.changes} />}
      <div className="line-more">
        {f.kind === "words" && <button className="switch strong" onClick={() => void answer(f, "yes")}>Yes, use them</button>}
        <Go to={lyricsPage(f.song)} className="switch grid place-items-center" go={(to) => { opens.set(f.song, f.kind === "words" ? { at: f.changes[0]?.at ?? undefined, fix: { id: f.id, raw: f.raw, who: f.who } } : { at: f.at ?? undefined, fix: { id: f.id, raw: null, who: f.who } }); go(to); }}>{f.kind === "words" ? "Listen and edit" : "Open that part"}</Go>
        {f.kind === "report" && <button className="quiet" onClick={() => void answer(f, "done")}>It is put right</button>}
        <button className="quiet" onClick={() => void answer(f, "no")}>Leave it as it is</button>
      </div>
    </section>)}
    {answered.length > 0 && <details className="named"><summary>Answered ({answered.length})</summary><ol>{answered.map((f) => <li key={f.id}><span>{f.title}</span> <span className="soft">from {f.who}: {ANSWER[f.state]}</span></li>)}</ol></details>}
  </div>;
}

const SHOWN = 6;
/** Line by line what would be different: what was, and what it would be. */
function Changes({ of }: { of: Change[] }) {
  const [all, setAll] = useState(false), shown = all ? of : of.slice(0, SHOWN);
  return <><ol className="changes">{shown.map((c, i) => <li key={i}><span className="soft">{c.at === null ? "" : when(c.at)}</span>
    <span className="min-w-0">{c.by !== undefined ? <>{c.now} <span className="soft">{Math.abs(c.by).toFixed(1)} s {c.by > 0 ? "later" : "earlier"}</span></> : <>{c.was !== null && <del>{c.was}</del>}{c.now !== null && <ins>{c.now}</ins>}</>}</span></li>)}</ol>
    {of.length > shown.length && <button className="quiet" onClick={() => setAll(true)}>Show all {of.length}</button>}</>;
}
