"use client";
import { useEffect, useState, type FormEvent } from "react";
import { ask, call } from "./kept.ts";

type Help = { key: string | null; at: string | null; is: "ready" | "key" | "away" | null; tailnet: string | null };
const GET_IT = "https://github.com/oguessyky/housetune-public/releases/latest";
const STATES = { ready: "It is there, and gets the next song.", key: "It is there, but has another key. Start the helper on it again and give it the key below.", away: "It is off, or not reachable. Until it is back, the songs are done here." };

/** Another computer that does the listening, because it is faster than the server. */
export function Helper() {
  const [help, setHelp] = useState<Help | null>(null), [address, setAddress] = useState(""), [seen, setSeen] = useState(false), [busy, setBusy] = useState(false), [note, setNote] = useState<string | null>(null);
  useEffect(() => { void ask<Help>("/api/helper").then(setHelp); }, []);
  if (!help?.key) return null;
  const turn = async (method: string, body?: object) => {
    setBusy(true); setNote(null);
    const answer = await call("/api/helper", { method, body: body && JSON.stringify(body) }).catch(() => null), said = (await answer?.json().catch(() => null)) as (Help & { error?: string }) | null;
    if (answer?.ok && said) { setHelp(said); setAddress(""); } else setNote(said?.error ?? "That did not work. Is Housetune still running?");
    setBusy(false);
  };
  return (
    <div className="options">
      <h2>A computer that helps</h2>
      <p className="soft leading-relaxed">Any computer of yours can prepare the songs faster. It needs <a className="underline" href="https://www.docker.com/products/docker-desktop/" target="_blank" rel="noreferrer">Docker Desktop</a>, Tailscale, and the <a className="underline" href={GET_IT} target="_blank" rel="noreferrer">Housetune helper</a>, which downloads about 800 MB once. It is asked first; when it is off, the songs are done here.</p>
      {help.at ? <div className="someone"><span className="min-w-0"><b className="block truncate">{help.at.replace(/^http:\/\//, "").replace(/:8000$/, "")}</b><span role="status" className="soft block text-sm">{help.is && STATES[help.is]}</span></span>
        <span className="flex gap-4 text-sm"><button className="quiet" disabled={busy} onClick={() => void turn("GET")}>Look again</button><button className="quiet" disabled={busy} onClick={() => void turn("DELETE")}>Remove</button></span></div>
        : <form className="flex items-center gap-3 py-1" onSubmit={(e: FormEvent) => { e.preventDefault(); void turn("PUT", { address }); }}>
          <input className="search" value={address} maxLength={200} placeholder="Its address, as the helper shows it" aria-label="Address of the computer that helps" autoComplete="off" spellCheck={false} onChange={(e) => setAddress(e.target.value)} />
          <button className="switch strong" disabled={busy || !address.trim()}>{busy ? "Looking" : "Use it"}</button>
        </form>}
      <p className="soft leading-relaxed">The helper asks for this key when it starts the first time. Treat it like a password.</p>
      <div className="flex items-center gap-3 py-2">
        <input className="search text-sm" readOnly type={seen ? "text" : "password"} autoComplete="off" value={help.key} aria-label="The key for the helper" onFocus={(e) => e.target.select()} />
        <button className="switch" onClick={() => setSeen(!seen)}>{seen ? "Hide" : "Show"}</button>
        <button className="switch strong" onClick={() => void navigator.clipboard.writeText(help.key!).then(() => setNote("Copied."), () => { setSeen(true); setNote("Select it and copy it."); })}>Copy</button>
      </div>
      <p role="status" className="text-sm" style={{ color: "var(--lamp)" }}>{note}</p>
    </div>
  );
}
