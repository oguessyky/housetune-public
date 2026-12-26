"use client";
import { useEffect, useState, type FormEvent } from "react";
import { ask } from "./kept.ts";

type Me = { username: string; name: string };

/** Who is signed in on the listening side, and the way out. */
export function Account() {
  const [me, setMe] = useState<Me | null>(null), [name, setName] = useState(""), [note, setNote] = useState<string | null>(null);
  const is = (a: Me | null) => { if (a) { setMe(a); setName(a.name); } return a; };
  useEffect(() => { void ask<Me>("/api/me").then(is); }, []);
  const save = async (e: FormEvent) => { e.preventDefault(); setNote(is(await ask<Me>("/api/me", { method: "PATCH", body: JSON.stringify({ name }) })) ? "Saved." : "That did not work. Try again in a moment."); };
  return (
    <div className="options">
      <h2>{me ? `Hello ${me.name}` : "You"}</h2>
      {me && <form className="flex flex-wrap items-center gap-3 py-1" onSubmit={(e) => void save(e)}>
        <input className="search flex-1" style={{ minWidth: "12rem" }} value={name} maxLength={40} placeholder={me.username} aria-label="What you want to be called here" onChange={(e) => { setName(e.target.value); setNote(null); }} />
        <button className="switch" disabled={name.trim() === me.name}>Change</button>
        <span role="status" style={{ color: "var(--lamp)" }}>{note}</span></form>}
      {me && <p className="soft leading-relaxed">Only you see that name. You sign in with <b>{me.username}</b>, which stays.</p>}
      <p className="soft leading-relaxed">For a new password, ask whoever invited you for a link.</p>
      <button className="switch my-2" onClick={() => void ask("/api/me", { method: "DELETE" }).then(() => location.assign("/"))}>Sign out here</button>
    </div>
  );
}
