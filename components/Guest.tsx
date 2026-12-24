"use client";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { AtParty, Pick, Seen } from "../lib/parties.ts";
import { caller } from "./kept.ts";
import { Resting } from "./Resting.tsx";

const LOST = "Housetune does not answer just now. Try again in a moment.", LOOK = 4000;
type Failed = { error: string };

/** A guest's phone at a party (D87): joining with the code on the screen, and picking songs. It plays nothing itself. */
export function Guest({ code, inside }: { code: string | null; inside: boolean }) {
  const [is, setIs] = useState<"in" | "out" | "over">(inside ? "in" : "out");
  return (
    <main className="house guest">
      {is === "in" ? <Picking onOut={(over) => setIs(over ? "over" : "out")} /> : <Join code={code} over={is === "over"} onIn={() => setIs("in")} />}
    </main>
  );
}

function Join({ code, over, onIn }: { code: string | null; over: boolean; onIn: () => void }) {
  const [typed, setTyped] = useState(over ? "" : code ?? ""), [name, setName] = useState(""), [note, setNote] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const enter = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setNote(null);
    const answer = await fetch("/api/party/join", { method: "POST", body: JSON.stringify({ code: typed, name }) }).catch(() => null);
    setBusy(false);
    if (answer?.ok) { history.replaceState(null, "", "/party"); onIn(); return; }
    setNote(((await answer?.json().catch(() => null)) as Failed | null)?.error ?? LOST);
  };
  return (
    <section className="welcome">
      <p className="brand">Housetune</p>
      <h1>{over ? "The party is over" : "Join the party"}</h1>
      <p className="soft leading-relaxed">{over ? "If there is another one, its code is on the screen." : "Pick songs on your phone. The big screen plays them."}</p>
      <form onSubmit={enter}>
        <label><span className="soft text-sm">Code on the screen</span><input className="search code" value={typed} required maxLength={8} autoComplete="off" autoCapitalize="characters" spellCheck={false} onChange={(e) => setTyped(e.target.value.toUpperCase())} /></label>
        <label><span className="soft text-sm">Your name, for when it is your turn</span><input className="search" value={name} required maxLength={40} autoComplete="given-name" autoCapitalize="words" onChange={(e) => setName(e.target.value)} /></label>
        <p role="alert" className="wrong">{note}</p>
        <button className="switch strong" disabled={busy}>{busy ? "One moment" : "Join"}</button>
      </form>
      <p className="soft text-sm leading-relaxed">You need no account. Everyone at the party sees your name, and it is forgotten afterwards.</p>
    </section>
  );
}

function Picking({ onOut }: { onOut: (over: boolean) => void }) {
  const [at, setAt] = useState<AtParty | null>(null), [view, setView] = useState<"songs" | "next">("songs"), [search, setSearch] = useState("");
  const [songs, setSongs] = useState<Pick[] | null>(null), [note, setNote] = useState<string | null>(null), [busy, setBusy] = useState<string | null>(null);
  const leave = useRef(onOut); useEffect(() => { leave.current = onOut; }, [onOut]);
  const [call] = useState(() => caller("/api/party/guest/session", () => leave.current(true)));
  const ask = useCallback(<T,>(url: string, method = "GET", body?: object): Promise<T | Failed> =>
    call(url, { method, ...(body && { body: JSON.stringify(body) }) }).then((r) => r.json() as Promise<T | Failed>).catch(() => ({ error: LOST })), [call]);

  const take = useCallback((answer: AtParty | Failed | null) => { if (!answer) leave.current(true); else if ("error" in answer) setNote(answer.error); else setAt(answer); }, []);
  useEffect(() => {
    const look = () => { if (!document.hidden) void ask<AtParty>("/api/party/guest").then((a) => { if (!a || !("error" in a)) take(a); }); };
    look();
    const again = setInterval(look, LOOK);
    document.addEventListener("visibilitychange", look);
    return () => { clearInterval(again); document.removeEventListener("visibilitychange", look); };
  }, [ask, take]);
  useEffect(() => {
    let still = true;
    const soon = setTimeout(() => void ask<{ songs: Pick[] }>(`/api/party/guest/songs?q=${encodeURIComponent(search)}`).then((a) => { if (!still) return; if ("error" in a) setNote(a.error); else setSongs(a.songs); }), search ? 200 : 0);
    return () => { still = false; clearTimeout(soon); };
  }, [search, ask]);
  useEffect(() => { if (!note) return; const gone = setTimeout(() => setNote(null), 5000); return () => clearTimeout(gone); }, [note]);

  const pick = async (song: Pick) => {
    setBusy(song.id);
    const answer = await ask<AtParty>("/api/party/guest", "POST", { song: song.id });
    setBusy(null); take(answer);
    if (answer && !("error" in answer)) setNote(`${song.title} is in the list.`);
  };
  const back = async (wish: Seen) => take(await ask<AtParty>(`/api/party/guest/${wish.id}`, "DELETE"));
  const out = async () => { await call("/api/party/guest", { method: "DELETE" }).catch(() => null); onOut(false); };

  const waiting = at?.wishes ?? [], mine = waiting.findIndex((w) => w.mine), there = new Map([...(at?.now ? [at.now] : []), ...waiting].map((w) => [w.song, w]));
  return <>
    <header className="guest-head">
      <div className="flex items-center justify-between gap-4">
        <p className="min-w-0 truncate"><span className="soft">You are </span><b>{at?.name}</b></p>
        <button className="quiet text-sm" onClick={() => void out()}>Leave</button>
      </div>
      <div className="guest-now" data-mine={!!at?.now?.mine}>
        {at?.now ? <><p className="truncate font-semibold">{at.now.mine ? "Your turn" : `Now ${at.now.who}`}: {at.now.title}</p><p className="truncate text-sm">{at.now.artist || "Unknown artist"}</p></>
          : <p>{mine === 0 ? "You are next." : mine > 0 ? `${mine} before you.` : "Pick a song, and you are in the list."}</p>}
      </div>
      <div className="segments" role="radiogroup" aria-label="What is shown">
        <label><input type="radio" name="view" checked={view === "songs"} onChange={() => setView("songs")} /><span>Songs</span></label>
        <label><input type="radio" name="view" checked={view === "next"} onChange={() => setView("next")} /><span>Up next{waiting.length > 0 && ` (${waiting.length})`}</span></label>
      </div>
      {view === "songs" && <input className="search" type="search" placeholder="Search by name or by sound" aria-label="Search the songs" value={search} onChange={(e) => setSearch(e.target.value)} />}
    </header>
    <div className="guest-list">
      {view === "songs" ? <>
        {!songs && <Resting rows={6} />}
        {songs?.map((s) => { const has = there.get(s.id); return <div key={s.id} className="someone">
          <span className="guest-song"><b className="block break-words">{s.title}</b><span className="soft block text-sm truncate">{s.artist || "Unknown artist"}</span></span>
          {has ? <span className="soft text-sm">{has.mine ? "You picked it" : "In the list"}</span> : <button className="switch" aria-label={`Pick ${s.title}`} disabled={busy === s.id} onClick={() => void pick(s)}>Pick</button>}
        </div>; })}
        {songs?.length === 0 && <p className="soft py-4">{search ? `Nothing matches “${search}”.` : "There are no songs here yet."}</p>}
        {songs?.length === 60 && <p className="soft py-4 text-sm">There are more. Search to find them.</p>}
      </> : <>
        {waiting.map((w, i) => <div key={w.id} className="someone">
          <span className="guest-song"><b className="block break-words">{w.title}</b><span className="soft block text-sm">{i + 1}. {w.mine ? "You" : w.who}</span></span>
          {w.mine && <button className="quiet text-sm" aria-label={`Take back ${w.title}`} onClick={() => void back(w)}>Take back</button>}
        </div>)}
        {at && !waiting.length && <p className="soft py-4">Nobody has picked a song yet.</p>}
      </>}
    </div>
    <p className="guest-note" role="status" data-on={!!note}>{note}</p>
  </>;
}
