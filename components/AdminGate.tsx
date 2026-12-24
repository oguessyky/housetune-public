"use client";
import { useState, type FormEvent } from "react";
import { call } from "./kept.ts";

const LOST = "Housetune does not answer just now. Is it still running?";
const said = async (answer: Response | null) => ((await answer?.json().catch(() => null)) as { error?: string } | null)?.error ?? LOST;

/** Before anyone signed in on the admin side: its password, or choosing one on the first visit. */
export function AdminGate({ first }: { first: boolean }) {
  const [password, setPassword] = useState(""), [seen, setSeen] = useState(first), [note, setNote] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const enter = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setNote(null);
    const answer = await fetch("/api/enter", { method: "POST", body: JSON.stringify({ password, first }) }).catch(() => null);
    if (answer?.ok) { location.reload(); return; }      // the page they came for opens now
    setNote(await said(answer)); setBusy(false);
  };
  return (
    <main className="house gate">
      <div className="stage" aria-hidden="true"><div className="still" /></div>
      <section className="welcome">
        <p className="brand">Housetune</p>
        <h1>{first ? "Choose a password" : "Sign in"}</h1>
        <p className="soft leading-relaxed">{first ? "This side can add and change everything, so from now on it opens with a password. The people you invited keep their own, and notice nothing." : "This is the admin side of Housetune. You stay signed in on this browser."}</p>
        <form onSubmit={enter}>
          <input type="hidden" name="username" autoComplete="username" value="admin" />
          <label><span className="soft text-sm">{first ? "Password, at least 8 letters" : "Password"}</span><input className="search" name="password" type={seen ? "text" : "password"} autoComplete={first ? "new-password" : "current-password"} minLength={first ? 8 : undefined} maxLength={200} required autoFocus value={password} onChange={(e) => setPassword(e.target.value)} /></label>
          <label className="flex items-center gap-3 text-sm soft"><input type="checkbox" className="onoff" role="switch" checked={seen} onChange={(e) => setSeen(e.target.checked)} />Show the password</label>
          <p role="alert" className="wrong">{note}</p>
          <button className="switch strong" disabled={busy}>{busy ? "One moment" : first ? "Save and open Housetune" : "Sign in"}</button>
        </form>
        <p className="soft text-sm leading-relaxed">{first ? "A few words together are easy to remember and hard to guess." : "Forgot it? Open Housetune's data folder, on the computer or NAS it runs on, and delete the file admin-password. Then open this page again to choose a new one. Your music stays as it is."}</p>
      </section>
    </main>
  );
}

/** In the settings: another password, and the way out. */
export function AdminAccount() {
  const [open, setOpen] = useState(false), [old, setOld] = useState(""), [password, setPassword] = useState(""), [note, setNote] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const change = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setNote(null);
    const answer = await call("/api/enter", { method: "PATCH", body: JSON.stringify({ old, password }) }).catch(() => null);
    setBusy(false);
    if (!answer?.ok) { setNote(await said(answer)); return; }
    setOld(""); setPassword(""); setOpen(false); setNote("Saved. Every other browser has to sign in again.");
  };
  return (
    <div className="options">
      <h2>Your password</h2>
      <p className="soft leading-relaxed">The admin side opens with it. You stay signed in on this browser until a month passes without a visit.</p>
      {open ? <form className="grid gap-3 py-2 max-w-sm" onSubmit={change}>
        <input type="hidden" name="username" autoComplete="username" value="admin" />
        <label><span className="soft text-sm">The password you have now</span><input className="search" name="old" type="password" autoComplete="current-password" maxLength={200} required autoFocus value={old} onChange={(e) => setOld(e.target.value)} /></label>
        <label><span className="soft text-sm">New password, at least 8 letters</span><input className="search" name="password" type="password" autoComplete="new-password" minLength={8} maxLength={200} required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        <p className="flex gap-2"><button className="switch strong" disabled={busy}>{busy ? "One moment" : "Save"}</button><button type="button" className="switch" onClick={() => { setOpen(false); setNote(null); }}>Cancel</button></p>
      </form> : <p className="flex flex-wrap gap-2 py-2"><button className="switch" onClick={() => { setOpen(true); setNote(null); }}>Change the password</button>
        <button className="switch" onClick={() => void call("/api/enter", { method: "DELETE" }).then(() => location.assign("/"))}>Sign out here</button></p>}
      <p role="status" className="soft text-sm">{note}</p>
    </div>
  );
}
