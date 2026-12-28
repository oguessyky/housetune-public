"use client";
import { useEffect, useState, type FormEvent } from "react";
import type { Blocked as One } from "../lib/block-list.ts";
import { Icon } from "./Icon.tsx";
import { call } from "./kept.ts";

const LOST = "That did not work. Is Housetune still running?";
const KINDS = [["singer", "Singer"], ["song", "Song"]] as const;
type Got = { blocked?: One[]; refused?: number; error?: string };
const send = (at: string, method = "GET", body?: unknown) => call(at, { method, ...(body !== undefined && { body: JSON.stringify(body) }) }).then((r) => r.json() as Promise<Got>).catch((): Got => ({}));

/** Singers and songs that nobody can ask for (D174), on the People page. */
export function Blocked({ onChanged }: { onChanged: () => void }) {
  const [all, setAll] = useState<One[] | null>(null), [kind, setKind] = useState<One["kind"]>("singer"), [name, setName] = useState(""), [note, setNote] = useState<string | null>(null), [busy, setBusy] = useState(false);
  useEffect(() => { let still = true; void send("/api/blocked").then((a) => { if (still && a.blocked) setAll(a.blocked); }); return () => { still = false; }; }, []);
  const change = async (doing: Promise<Got>, then?: (got: Got) => string | null) => {
    setBusy(true); const got = await doing; setBusy(false);
    if (!got.blocked) { setNote(got.error ?? LOST); return; }
    setAll(got.blocked); setNote(then?.(got) ?? null); onChanged();
  };
  const add = (e: FormEvent) => { e.preventDefault(); void change(send("/api/blocked", "POST", { kind, name }), ({ refused = 0 }) => { setName(""); return refused ? `${refused === 1 ? "1 song that waited was" : `${refused} songs that waited were`} answered with “Not this time”.` : null; }); };
  return <div className="options">
    <h2>What they cannot ask for</h2>
    <p className="soft">Who asks for one of these is told that it cannot be asked for, and it never reaches you. Songs that are in your music already stay.</p>
    <form className="block-form" onSubmit={add}>
      <span className="segments" role="radiogroup" aria-label="What to block">{KINDS.map(([is, says]) => <label key={is}><input type="radio" name="block" checked={kind === is} onChange={() => setKind(is)} /><span>{says}</span></label>)}</span>
      <input className="search" value={name} maxLength={100} placeholder={kind === "singer" ? "Name of the singer" : "Name of the song"} aria-label={kind === "singer" ? "Name of the singer" : "Name of the song"} onChange={(e) => setName(e.target.value)} />
      <button className="switch strong" disabled={busy || !name.trim()}>Block</button>
    </form>
    <p role="status" className="text-sm" style={{ color: "var(--lamp)" }}>{note}</p>
    {!!all?.length && <ul className="blocked">{all.map((b) => <li key={b.id}><span className="min-w-0 break-words"><b>{b.name}</b> <span className="soft text-sm">{b.kind === "singer" ? "singer" : "song"}</span></span>
      <button className="key" aria-label={`${b.name} can be asked for again`} title="Can be asked for again" disabled={busy} onClick={() => void change(send(`/api/blocked/${b.id}`, "DELETE"))}><Icon name="close" size={18} /></button></li>)}</ul>}
  </div>;
}
