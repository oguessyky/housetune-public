"use client";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { Invite, Person } from "../lib/people.ts";
import type { Asked } from "../lib/requests.ts";
import { Blocked } from "./Blocked.tsx";
import { ask, call } from "./kept.ts";
import { Resting } from "./Resting.tsx";
import { Go } from "./Songs.tsx";

export type Around = { people: Person[]; invites: Invite[]; imports: boolean; heard: number; songs: number; waiting: number; /** Of those, what is on the Reports page. */ reports: number; online: boolean; address: string };
const LOST = "That did not work. Is Housetune still running?";
const day = (at: string) => new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "long" });
const ago = (at: string | null) => {
  if (!at) return "Not here yet";
  const days = Math.floor((Date.now() - Date.parse(at)) / 86400_000);
  return days < 1 ? "Here today" : days === 1 ? "Here yesterday" : `Last here ${days} days ago`;
};
const says = async (url: string, method: string, body?: unknown): Promise<string | null> =>
  call(url, { method, body: body === undefined ? undefined : JSON.stringify(body) }).then(async (r) => (r.ok ? null : ((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? LOST), () => LOST);

/** Who may listen, what they ask for, and what they hear. Only the admin's side has this page. */
export function People({ onSongs, go }: { onSongs: () => void; go: (path: string) => void }) {
  const [all, setAll] = useState<Around | null>(null), [asked, setAsked] = useState<Asked[] | null>(null), [failed, setFailed] = useState(false), [note, setNote] = useState<string | null>(null);
  const [made, setMade] = useState<{ link: string; whose: string; again: boolean } | null>(null), [whom, setWhom] = useState(""), [asks, setAsks] = useState(true);
  const look = useCallback(async () => {
    const [a, b] = await Promise.all([ask<Around>("/api/people"), ask<{ requests: Asked[] }>("/api/requests")]);
    setFailed(!a || !b);
    if (a) setAll(a);
    if (b) setAsked(b.requests);
  }, []);
  const coming = !!asked?.some((r) => r.state === "taken" && !r.song && !r.failed), before = useRef(false);
  useEffect(() => {
    void look();
    if (before.current && !coming) onSongs();      // what was fetched is there now
    before.current = coming;
    const again = setInterval(() => void look(), coming ? 3000 : 20_000);
    return () => clearInterval(again);
  }, [look, coming, onSongs]);
  const change = async (doing: Promise<string | null>) => { setNote(await doing); await look(); };

  const invite = async (body: { note: string; asks: boolean } | { person: string }, whose: string) => {
    const got = await ask<{ code: string }>("/api/invites", { method: "POST", body: JSON.stringify(body) });
    if (!got || !all) { setNote(LOST); return; }
    setNote(null); setWhom(""); setAsks(true); setMade({ link: `${all.address}/join/${got.code}`, whose, again: "person" in body });
    await look();
  };
  const waiting = asked?.filter((r) => r.state === "waiting") ?? [];
  return (
    <section className="page" data-on="true" aria-label="People">
      <div className="sheet">
        <header className="head"><h1>People</h1></header>
        {failed && <p role="status" className="soft py-2">Housetune does not answer just now. It is asked again by itself.</p>}
        {!all && !failed && <Resting rows={4} />}
        {note && <p role="alert" className="py-2" style={{ color: "var(--lamp)" }}>{note}</p>}
        {all && <>
          {asked && asked.length > 0 && <div className="options">
            <h2>Songs they ask for{waiting.length > 0 && ` (${waiting.length})`}</h2>
            <p className="soft">A song you say yes to comes from YouTube, for personal use only. They can then hear it.</p>
            {waiting.map((r) => <Wish key={r.id} of={r} onAnswer={(body) => change(says(`/api/requests/${r.id}`, "POST", body))} />)}
            <p className="py-2"><Go to="/people/requests" go={go} className="switch inline-grid place-items-center">See who asked for what</Go></p>
          </div>}

          <div className="options">
            <h2>Invite someone</h2>
            <form className="flex items-center gap-3 py-1" onSubmit={(e) => { e.preventDefault(); void invite({ note: whom, asks }, whom.trim()); }}>
              <input className="search" value={whom} maxLength={40} placeholder="Who is it for?" aria-label="The name you know them by, only you see this" required onChange={(e) => setWhom(e.target.value)} />
              <button className="switch strong" disabled={!whom.trim()}>Make a link</button>
            </form>
            <label className="part keep"><span>They may ask for new songs</span><input type="checkbox" className="onoff" role="switch" checked={asks} onChange={(e) => setAsks(e.target.checked)} /></label>
            <p className="soft text-sm">The link is for one person, and works for 7 days. You see them by the name you write here; they never do.</p>
            {made && <Ready key={made.link} {...made} online={all.online} onDone={() => setMade(null)} />}
            {all.invites.map((i) => <div key={i.id} className="someone"><span><b>{i.note || "Someone"}</b><span className="soft block text-sm">{i.again ? "New password" : "Invited"}, until {day(i.until)}{!i.asks && ". May not ask for songs"}</span></span>
              <button className="quiet text-sm" onClick={() => void change(says(`/api/invites/${i.id}`, "DELETE"))}>Take back</button></div>)}
          </div>

          <div className="options">
            <h2>Who can listen</h2>
            {all.people.length ? all.people.map((p) => <Someone key={p.id} of={p} onAsks={(may) => void change(says(`/api/people/${p.id}`, "PATCH", { asks: may }))} onNew={() => void invite({ person: p.id }, p.name)} onRemove={() => void change(says(`/api/people/${p.id}`, "DELETE"))} />)
              : <p className="soft py-1">Nobody yet. They can play, sing along and ask for songs, and change nothing.</p>}
          </div>

          <Blocked onChanged={() => void look()} />

          <div className="options">
            <h2>What they hear</h2>
            <label className="part keep"><span>Songs from YouTube too</span><input type="checkbox" className="onoff" role="switch" checked={all.imports} onChange={(e) => void change(says("/api/people", "PATCH", { imports: e.target.checked }))} /></label>
            <p className="soft leading-relaxed">Those are for personal use only: letting others hear them is your choice and your responsibility.</p>
            <p role="status" className="py-2">They hear {all.heard} of {all.songs} songs. <span className="soft">For one song, use its menu.</span></p>
          </div>

          <div className="options">
            <h2>Their address</h2>
            <p className="leading-relaxed"><a className="underline" href={all.address} target="_blank" rel="noreferrer">{all.address.replace(/^https?:\/\//, "")}</a></p>
            <p className="soft">{all.online ? "On the internet. Your side never is." : "Opens on this computer only. It is not on the internet yet."}</p>
          </div>
        </>}
      </div>
    </section>
  );
}

/** One song someone asked for. A name has to be found by the admin, a link is ready to go. */
function Wish({ of, onAnswer }: { of: Asked; onAnswer: (body: { answer: "yes" | "no"; link?: string }) => Promise<void> }) {
  const [link, setLink] = useState(""), [busy, setBusy] = useState(false);
  const answer = async (body: { answer: "yes" | "no"; link?: string }) => { setBusy(true); await onAnswer(body); setBusy(false); };
  return (
    <form className="wish" onSubmit={(e: FormEvent) => { e.preventDefault(); void answer({ answer: "yes", ...(!of.video && { link }) }); }}>
      <p className="flex flex-wrap items-baseline justify-between gap-x-4 min-w-0"><span className="min-w-0"><b className="break-words">{of.video ? <a className="underline" href={of.said} target="_blank" rel="noreferrer">{of.title ?? of.named ?? of.said.replace("https://www.", "")}</a> : of.said}</b><span className="soft text-sm ml-3">{of.who}, {day(of.at)}</span></span>
        {!of.video && <a className="quiet text-sm underline" target="_blank" rel="noreferrer" href={`https://www.youtube.com/results?search_query=${encodeURIComponent(of.said)}`}>Look for it on YouTube</a>}</p>
      <p className="flex flex-wrap items-center gap-3">{!of.video && <input className="search flex-1" style={{ minWidth: "12rem" }} value={link} placeholder="Paste its YouTube link" aria-label={`YouTube link for ${of.said}`} onChange={(e) => setLink(e.target.value)} />}
        <button className="switch strong" disabled={busy || (!of.video && !link.trim())}>Get it</button><button type="button" className="switch" disabled={busy} onClick={() => void answer({ answer: "no" })}>Not this time</button></p>
    </form>
  );
}

function Someone({ of, onAsks, onNew, onRemove }: { of: Person; onAsks: (may: boolean) => void; onNew: () => void; onRemove: () => void }) {
  const [sure, setSure] = useState(false);
  return (
    <div className="someone">
      <span className="min-w-0 flex-1"><b className="block truncate">{of.name}</b><span className="soft block text-sm">Signs in as {of.username}. {ago(of.seen)}{of.devices > 1 ? `, on ${of.devices} devices` : ""}</span></span>
      {sure ? <span className="flex flex-wrap items-center gap-3 text-sm">Remove {of.name}?<button className="switch" onClick={onRemove}>Remove</button><button className="quiet" autoFocus onClick={() => setSure(false)}>Keep</button></span>
        : <span className="flex flex-wrap items-center gap-x-4 text-sm"><label className="may-ask"><span>May ask for songs</span><input type="checkbox" className="onoff" role="switch" aria-label={`${of.name} may ask for songs`} checked={of.asks} onChange={(e) => onAsks(e.target.checked)} /></label><button className="quiet" onClick={onNew}>New password</button><button className="quiet" onClick={() => setSure(true)}>Remove</button></span>}
    </div>
  );
}

/** The link, which is only told now: Housetune itself does not keep it. */
function Ready({ link, whose, again, online, onDone }: { link: string; whose: string; again: boolean; online: boolean; onDone: () => void }) {
  const field = useRef<HTMLInputElement>(null), [said, setSaid] = useState<string | null>(null);
  const copy = async () => { try { await navigator.clipboard.writeText(link); setSaid("Copied. Now send it to them."); } catch { field.current?.select(); setSaid("Press Ctrl+C to copy it."); } };
  return (
    <div className="ready" role="status">
      <p><b>{again ? `A new password for ${whose}` : `The link${whose ? ` for ${whose}` : ""}`}</b></p>
      <p className="soft text-sm">{again ? "The old one works until they use it." : "It is shown only now, so copy it."}{!online && " It opens on this computer only, for now."}</p>
      <p className="flex items-center gap-3"><input ref={field} className="search text-sm" readOnly value={link} aria-label="The invite link" onFocus={(e) => e.target.select()} /><button className="switch strong" onClick={() => void copy()}>Copy</button></p>
      <p className="flex items-center justify-between gap-3 text-sm"><span style={{ color: "var(--lamp)" }}>{said}</span><button className="quiet" onClick={onDone}>Done</button></p>
    </div>
  );
}
