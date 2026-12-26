"use client";
import { useState, type FormEvent } from "react";
import { passwordProblem } from "../lib/password-rules.ts";
import { Rules } from "./Rules.tsx";

const LOST = "Housetune does not answer just now. Try again in a moment.";
type Props = { join?: { code: string; name: string | null } | "old" };

/** All that is there before someone signed in: signing in, or using an invite. It knows nothing about the music. */
export function Gate({ join }: Props) {
  const invite = join && join !== "old" ? join : null, again = invite?.name ?? null;
  const [name, setName] = useState(again ?? ""), [password, setPassword] = useState(""), [seen, setSeen] = useState(false), [note, setNote] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const enter = async (e: FormEvent) => {
    e.preventDefault();
    const wrong = invite && passwordProblem(password, name);
    if (wrong) { setNote(wrong); return; }
    setBusy(true); setNote(null);
    const answer = await fetch(invite ? "/api/join" : "/api/sign-in", { method: "POST", body: JSON.stringify({ code: invite?.code, name, password }) }).catch(() => null);
    if (answer?.ok) { if (invite || join) location.replace("/"); else location.reload(); return; }      // the page they came for opens now
    setNote(((await answer?.json().catch(() => null)) as { error?: string } | null)?.error ?? LOST); setBusy(false);
  };
  return (
    <main className="house gate">
      <div className="stage" aria-hidden="true"><div className="still" /></div>
      <section className="welcome">
        <p className="brand">Housetune</p>
        {join === "old" ? <>
          <h1>This link does not work any more</h1>
          <p className="soft leading-relaxed">An invite works once, and for 7 days. Ask whoever sent it to you for a new one.</p>
          <p className="pt-4"><a className="switch inline-block" href="/">I have a password already</a></p>
        </> : <>
          <h1>{again ? `Hello ${again}` : invite ? "You are invited" : "Sign in"}</h1>
          <p className="soft leading-relaxed">{again ? "Choose a new password. You are then signed out everywhere else." : invite ? "Choose a username and a password. With them you can listen here on any of your devices." : "This music is only for people who were invited."}</p>
          <form onSubmit={enter}>
            {!again && <label><span className="soft text-sm">Username</span><input className="search" name="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={30} required autoFocus value={name} onChange={(e) => setName(e.target.value)} /></label>}
            {again && <input type="hidden" name="username" autoComplete="username" value={again} />}
            <label><span className="soft text-sm">{invite ? "New password" : "Password"}</span><input className="search" name="password" type={seen ? "text" : "password"} autoComplete={invite ? "new-password" : "current-password"} aria-describedby={invite ? "rules" : undefined} maxLength={200} required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
            {invite && <Rules id="rules" password={password} name={name} />}
            <label className="flex items-center gap-3 text-sm soft"><input type="checkbox" className="onoff" role="switch" checked={seen} onChange={(e) => setSeen(e.target.checked)} />Show the password</label>
            <p role="alert" className="wrong">{note}</p>
            <button className="switch strong" disabled={busy}>{busy ? "One moment" : invite ? again ? "Save and listen" : "Join and listen" : "Sign in"}</button>
          </form>
          <p className="soft text-sm leading-relaxed">{invite ? "Whoever invited you can see your username, but never your password." : "Forgot your password? Ask whoever invited you for a new link."}</p>
        </>}
      </section>
    </main>
  );
}
