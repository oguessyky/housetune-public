"use client";
import { useEffect, useState, type FormEvent } from "react";
import { ask, call } from "./kept.ts";

type Help = { key: string | null; at: string | null; is: "ready" | "key" | "away" | null; tailnet: string | null };
const GET_IT = "https://github.com/oguessyky/housetune-public/releases/latest", MORE = "https://oguessyky.github.io/housetune-public/helper/";
const STATES = { ready: "It is there, and gets the next song.", key: "It is there, but has another key. On that computer delete the file key.txt beside the start file, open the start file again, and paste the key from step 3.", away: "It is off, or not reachable. Is it on, with Docker Desktop and Tailscale running? Until it is back, the songs are done here." };
const Out = ({ to, children }: { to: string; children: string }) => <a className="underline" href={to} target="_blank" rel="noreferrer">{children}</a>;

/** The key, hidden until someone looks, and the button that copies it. */
function Key({ value }: { value: string }) {
  const [seen, setSeen] = useState(false), [note, setNote] = useState<string | null>(null);
  const copy = () => void navigator.clipboard.writeText(value).then(() => setNote("Copied. Treat it like a password."), () => { setSeen(true); setNote("Select it and copy it."); });
  return <>
    <span className="flex items-center gap-3 py-1">
      <input className="search text-sm" readOnly type={seen ? "text" : "password"} autoComplete="off" value={value} aria-label="The key for the helper" onFocus={(e) => e.target.select()} />
      <button className="switch" onClick={() => setSeen(!seen)}>{seen ? "Hide" : "Show"}</button>
      <button className="switch strong" onClick={copy}>Copy</button>
    </span>
    <span role="status" className="block text-sm" style={{ color: "var(--lamp)" }}>{note}</span>
  </>;
}

/** Where the address goes that the helper shows. */
function Address({ busy, onUse }: { busy: boolean; onUse: (address: string) => void }) {
  const [address, setAddress] = useState("");
  return <form className="flex items-center gap-3 py-1" onSubmit={(e: FormEvent) => { e.preventDefault(); onUse(address); }}>
    <input className="search" value={address} maxLength={200} placeholder="100.64.0.7" aria-label="Address of the computer that helps" autoComplete="off" spellCheck={false} onChange={(e) => setAddress(e.target.value)} />
    <button className="switch strong" disabled={busy || !address.trim()}>{busy ? "Looking" : "Use it"}</button>
  </form>;
}

/** Another computer that does the listening, because it is faster than the server, and how to set it up (D101). */
export function Helper() {
  const [help, setHelp] = useState<Help | null>(null), [busy, setBusy] = useState(false), [note, setNote] = useState<string | null>(null);
  useEffect(() => { void ask<Help>("/api/helper").then(setHelp); }, []);
  if (!help?.key) return null;
  const turn = async (method: string, body?: object) => {
    setBusy(true); setNote(null);
    const answer = await call("/api/helper", { method, body: body && JSON.stringify(body) }).catch(() => null), said = (await answer?.json().catch(() => null)) as (Help & { error?: string }) | null;
    if (answer?.ok && said) setHelp(said); else setNote(said?.error ?? "That did not work. Is Housetune still running?");
    setBusy(false);
  };
  const steps = <>
    <ol className="steps">
      <li><div><b>Have two programs ready</b>
        <p>On the computer that is to help, install <Out to="https://www.docker.com/products/docker-desktop/">Docker Desktop</Out> and <Out to="https://tailscale.com/download">Tailscale</Out>, and start both. Sign in to Tailscale with the same account as for this server.</p></div></li>
      <li><div><b>Open the helper</b>
        <p><Out to={GET_IT}>Download the Housetune helper</Out>: the zip with <em>helper</em> in its name. Unpack it where it can stay, such as Documents. Then double click <b>Start on Windows</b> or <b>Start on a Mac</b>.</p>
        <p className="soft">If the computer warns you: on Windows press More info, then Run anyway. On a Mac open System Settings, Privacy &amp; Security, and press Open Anyway.</p></div></li>
      <li><div><b>Give it this key</b>
        <Key value={help.key} />
        <p>A window opens and asks for it. On Windows, click in the window with the right mouse button to paste. On a Mac, press Command and V. Then press Enter. The first time it downloads about 800 MB, so give it a while.</p>
        <figure className="window" role="img" aria-label="The window of the helper: it asks for the key, downloads once, says that it is running, and shows an address">
          <samp>press Copy beside the key.</samp><i>paste, then Enter</i>
          <samp>The first time this downloads about 800 MB</samp>
          <samp>It is running, and starts by itself with Docker Desktop.</samp>
          <strong>100.64.0.7</strong><i>the address for step 4</i>
        </figure></div></li>
      <li><div><b>Type the address it shows</b>
        <p>At the end the window shows an address, such as 100.64.0.7.</p>
        {help.at ? <p className="soft">It has one already. To use another computer, press Remove first.</p> : <Address busy={busy} onUse={(address) => void turn("PUT", { address })} />}</div></li>
    </ol>
    <p className="soft leading-relaxed">From then on it starts by itself with Docker Desktop. <Out to={MORE}>The same with more pictures, and how to stop it</Out></p>
  </>;
  return (
    <div className="options">
      <h2>A computer that helps</h2>
      <p className="soft leading-relaxed">Every new song is listened to once, for its lyrics and for karaoke. This server does that by itself, slowly. A Windows PC or a Mac of yours is faster. When it is off, the songs are done here.</p>
      {help.at && <div className="someone"><span className="min-w-0"><b className="block truncate">{help.at.replace(/^http:\/\//, "").replace(/:8000$/, "")}</b><span role="status" className="soft block text-sm">{help.is && STATES[help.is]}</span></span>
        <span className="flex gap-4 text-sm"><button className="quiet" disabled={busy} onClick={() => void turn("GET")}>Look again</button><button className="quiet" disabled={busy} onClick={() => void turn("DELETE")}>Remove</button></span></div>}
      {help.at ? <details className="named" open={help.is === "key"}><summary>How it is set up</summary>{steps}</details> : steps}
      <p role="status" className="text-sm" style={{ color: "var(--lamp)" }}>{note}</p>
    </div>
  );
}
