"use client";
import { useEffect, useState } from "react";
import { ask } from "./kept.ts";

type OwnKey = { key: string | null; until?: string };
/** For a program of one's own, such as a shortcut on a phone, that talks to Housetune. */
export function Keys() {
  const [own, setOwn] = useState<OwnKey | null>(null), [seen, setSeen] = useState(false), [note, setNote] = useState<string | null>(null);
  useEffect(() => { void ask<OwnKey>("/api/key").then(setOwn); }, []);
  const turn = (method: string, says: string) => void ask<OwnKey>("/api/key", { method }).then((a) => { if (a) setOwn(a); setNote(a ? says : "That did not work. Is Housetune still running?"); });
  if (!own) return null;
  return (
    <div className="options">
      <h2>Your key for other programs</h2>
      <p className="soft leading-relaxed">A program of your own can use Housetune with this key, sent as X-API-Key. It is only yours, and changes by itself every month; the one before works for another week. Treat it like a password.</p>
      {own.key ? <>
        <div className="flex items-center gap-3 py-2">
          <input className="search text-sm" readOnly type={seen ? "text" : "password"} autoComplete="off" value={own.key} aria-label="Your key" onFocus={(e) => e.target.select()} />
          <button className="switch" onClick={() => setSeen(!seen)}>{seen ? "Hide" : "Show"}</button>
          <button className="switch strong" onClick={() => void navigator.clipboard.writeText(own.key!).then(() => setNote("Copied."), () => { setSeen(true); setNote("Select it and copy it."); })}>Copy</button>
        </div>
        <p className="soft text-sm">Changes by itself on {new Date(own.until!).toLocaleDateString(undefined, { day: "numeric", month: "long" })}.</p>
        <div className="flex flex-wrap gap-4 text-sm"><button className="quiet" onClick={() => turn("POST", "This is your new key. The old one stopped working.")}>Make a new one now</button><button className="quiet" onClick={() => turn("DELETE", "Your key stopped working.")}>Remove it</button></div>
      </> : <button className="switch my-2" onClick={() => turn("POST", "This is your key.")}>Make a key</button>}
      <p role="status" className="text-sm" style={{ color: "var(--lamp)" }}>{note}</p>
    </div>
  );
}
