"use client";
import { useEffect, useState, type FormEvent } from "react";
import { HELP } from "./help-site.ts";
import { Fold } from "./Fold.tsx";
import { ask, call } from "./kept.ts";

type State = "ready" | "key" | "away";
type Help = { key: string | null; helpers: { at: string; is: State }[]; most: number; alongside: boolean; tailnet: string | null };
/** The page of the help that has the button for the helper, and the same steps with pictures. */
const GET_IT = HELP + "helper/";
const STATES: Record<State, string> = { ready: "Ready", key: "It has another key. On that computer delete the file key.txt beside the start file, open the start file again, and paste the key from step 3.", away: "Off, or not reachable. Docker Desktop and Tailscale have to run on it." };
const stateOf = (all: Help["helpers"]) => { const ready = all.filter((h) => h.is === "ready").length; return !all.length ? "None yet" : all.length === 1 ? { ready: "Ready", key: "Needs its key", away: "Off" }[all[0].is] : `${ready} of ${all.length} ready`; };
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

/** Other computers that do the listening, because they are faster than the server (D108), and how to set one up (D101). */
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
        <p>Open <Out to={GET_IT}>the page of the helper</Out> and press <b>Download the helper</b>. Unpack the zip where it can stay, such as Documents. Then double click <b>Start on Windows</b> or <b>Start on a Mac</b>.</p>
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
        <Address key={help.helpers.length} busy={busy} onUse={(address) => void turn("PUT", { address })} /></div></li>
    </ol>
    <p className="soft leading-relaxed">From then on it starts by itself with Docker Desktop. <Out to={GET_IT}>The same with more pictures, and how to stop it</Out></p>
  </>;
  return (
    <Fold name="A computer that helps" state={stateOf(help.helpers)} calls={help.helpers.some((h) => h.is === "key")}>
      <p className="soft leading-relaxed">A Windows PC or a Mac prepares songs faster than this server. Up to {help.most} can share the work. When all are off, the server does it.</p>
      {help.helpers.map((h) => <div key={h.at} className="someone"><span className="min-w-0"><b className="block truncate">{h.at.replace(/^http:\/\//, "").replace(/:8000$/, "")}</b><span role="status" className="soft block text-sm">{STATES[h.is]}</span></span>
        <button className="quiet text-sm" disabled={busy} aria-label={`Remove ${h.at.replace(/^http:\/\//, "")}`} onClick={() => void turn("DELETE", { address: h.at })}>Remove</button></div>)}
      {help.helpers.length > 0 && <button className="quiet text-sm" disabled={busy} onClick={() => void turn("GET")}>{busy ? "Looking" : "Look again"}</button>}
      {help.helpers.length > 0 && <label className="flex items-center gap-4 py-2"><span className="flex-1">This server prepares songs too<span className="soft block text-sm">Slower, and one at a time. The song you open is left to the faster computer. Off: this server rests while another one works.</span></span>
        <input type="checkbox" className="onoff" role="switch" checked={help.alongside} disabled={busy} onChange={(e) => { setHelp({ ...help, alongside: e.target.checked }); void turn("PATCH", { alongside: e.target.checked }); }} /></label>}
      {help.helpers.length < help.most && <details className="named" open={!help.helpers.length || undefined}><summary>{help.helpers.length ? "Add another computer" : "How to set one up"}</summary>{steps}</details>}
      <p role="status" className="text-sm" style={{ color: "var(--lamp)" }}>{note}</p>
    </Fold>
  );
}
