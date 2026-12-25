"use client";
import { useState, type FormEvent } from "react";
import { WHAT, type What } from "../lib/fix.ts";
import { sayTime } from "../lib/edit-lines.ts";
import { call } from "./kept.ts";

const LOST = "That did not work. Try again in a moment.";
/** Says to whoever runs this Housetune what is wrong with a song's lyrics, and at which part (D145). */
export function Report({ song, at, onDone }: { song: string; /** Where the song is now; null when another one plays. */ at: number | null; onDone: (says: string) => void }) {
  const [what, setWhat] = useState<What>("words"), [here, setHere] = useState(at !== null), [said, setSaid] = useState(""), [note, setNote] = useState<string | null>(null), [busy, setBusy] = useState(false), [then] = useState(at);
  const send = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    const answer = await call(`/api/songs/${song}/lyrics/fix`, { method: "POST", body: JSON.stringify({ report: { what, at: here ? then : null, said } }) }).then((r) => r.json() as Promise<{ error?: string }>).catch(() => null);
    setBusy(false);
    if (answer && !answer.error) onDone("Sent. Thank you."); else setNote(answer?.error ?? LOST);
  };
  return <form className="grid gap-2 px-3 pb-2" onSubmit={send}>
    <fieldset className="report-what"><legend className="sr-only">What is wrong</legend>
      {(Object.keys(WHAT) as What[]).map((is) => <label key={is}><input type="radio" name="what" checked={what === is} onChange={() => setWhat(is)} /><span>{WHAT[is]}</span></label>)}</fieldset>
    {then !== null && <label className="report-at"><input type="checkbox" className="onoff" role="switch" checked={here} onChange={(e) => setHere(e.target.checked)} /><span>Only this part, at {sayTime(then).replace(/\.\d+$/, "")}</span></label>}
    <input className="search" value={said} maxLength={300} placeholder={what === "other" ? "What is it?" : "Anything to add?"} aria-label="In your own words" onChange={(e) => setSaid(e.target.value)} />
    {note && <p role="alert" className="text-sm" style={{ color: "var(--lamp)" }}>{note}</p>}
    <button className="switch strong justify-self-start" disabled={busy || (what === "other" && !said.trim())}>Send</button>
  </form>;
}
