"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { Mine } from "../lib/fixes.ts";
import { WHAT } from "../lib/fix.ts";
import type { Request } from "../lib/requests.ts";
import type { Song } from "../lib/songs.ts";
import { ask, call } from "./kept.ts";
import { Resting } from "./Resting.tsx";
import type { Player } from "./usePlayer.ts";

const LOST = "That did not work. Try again in a moment.";
const STATE = { waiting: "Waiting for an answer", taken: "Yes, it is on its way", refused: "Not this time" };
const FIXED = { waiting: "Waiting for an answer", taken: "Put right, thank you", refused: "It stays as it is" };

/** Asking for a song that is not here (D11). Only the listeners' side has this page. */
export function Ask({ player }: { player: Player }) {
  const [fixes, setFixes] = useState<Mine[]>([]);
  const [mine, setMine] = useState<Request[] | null>(null), [asks, setAsks] = useState(true), [text, setText] = useState(""), [note, setNote] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const look = useCallback(() => void ask<{ requests: Request[]; asks: boolean }>("/api/requests").then((a) => { if (a) { setMine(a.requests); setAsks(a.asks); } void ask<{ fixes: Mine[] }>("/api/fixes").then((f) => { if (f) setFixes(f.fixes); }); }), []);
  useEffect(() => { look(); const again = setInterval(look, 15_000); return () => clearInterval(again); }, [look]);
  const send = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const answer = await call("/api/requests", { method: "POST", body: JSON.stringify({ song: text }) }).then((r) => r.json() as Promise<{ requests?: Request[]; error?: string }>).catch(() => null);
    setBusy(false);
    if (answer?.requests) { setMine(answer.requests); setText(""); setNote("Sent. You see the answer here."); } else setNote(answer?.error ?? LOST);
  };
  const play = async (id: string) => { const song = await ask<Song>(`/api/songs/${id}`); if (song) player.pick(song, { songs: [song], next: null, playlist: null, name: "your wishes" }); else setNote(LOST); };
  return (
    <section className="page" data-on="true" aria-label="Ask for a song">
      <div className="sheet">
        <header className="head"><h1>Ask for a song</h1></header>
        {!asks ? <p className="soft leading-relaxed pb-6">New songs cannot be asked for from your sign-in. Whoever runs this Housetune can change that.</p> : <div className="options">
          <p className="soft leading-relaxed">Is something missing? Write its name and who sings it, or paste its YouTube link. Whoever runs this Housetune looks at it and answers.</p>
          <form className="flex items-center gap-3 py-2" onSubmit={send}>
            <input className="search" value={text} maxLength={300} placeholder="A song and its singer, or a link" aria-label="The song you would like" onChange={(e) => setText(e.target.value)} />
            <button className="switch strong" disabled={busy || !text.trim()}>Ask</button>
          </form>
          <p role="status" className="text-sm" style={{ color: "var(--lamp)" }}>{note}</p>
        </div>}
        {!mine && <Resting rows={3} />}
        {!!mine?.length && <div className="options">
          <h2>What you asked for</h2>
          {mine.map((r) => <div key={r.id} className="someone">
            <span className="min-w-0"><b className="block break-words">{r.title ?? r.named ?? r.said.replace("https://www.", "")}</b><span className="soft block text-sm">{r.song ? "It is here" : STATE[r.state]}</span></span>
            {r.song ? <button className="switch" onClick={() => void play(r.song!)}>Play</button>
              : r.state === "waiting" && <button className="quiet text-sm" onClick={() => void ask<{ requests: Request[] }>(`/api/requests/${r.id}`, { method: "DELETE" }).then((a) => { if (a) setMine(a.requests); else setNote(LOST); })}>Take back</button>}
          </div>)}
        </div>}
        {fixes.length > 0 && <div className="options">
          <h2>Lyrics you sent in</h2>
          {fixes.map((f) => <div key={f.id} className="someone">
            <span className="min-w-0 flex-1"><b className="block break-words">{f.title}</b><span className="soft block text-sm">{f.kind === "words" ? "Other lyrics" : WHAT[f.what!]}. {FIXED[f.state]}</span></span>
            {f.state === "waiting" && <button className="quiet text-sm" onClick={() => void ask<{ fixes: Mine[] }>(`/api/fixes/${f.id}`, { method: "DELETE" }).then((a) => { if (a) setFixes(a.fixes); else setNote(LOST); })}>Take back</button>}
          </div>)}
        </div>}
      </div>
    </section>
  );
}
