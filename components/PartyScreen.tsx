"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { upNext, type Queue } from "../lib/queue.ts";
import { joinLink } from "../lib/party-code.ts";
import { qrOf } from "../lib/qr.ts";
import { Popup, type Place } from "./Popup.tsx";
import type { PartyHere } from "./useParty.ts";

const plain = (address: string) => address.replace(/^https?:\/\//, "");

/** The code a phone's camera reads. It is dark on light in every theme, because not every camera reads it the other way round. */
function Qr({ text }: { text: string }) {
  const drawn = useMemo(() => {
    const rows = qrOf(text);
    return rows && { n: rows.length + 8, d: rows.map((row, y) => row.map((on, x) => (on ? `M${x + 4} ${y + 4}h1v1h-1z` : "")).join("")).join("") };
  }, [text]);
  return drawn && <svg className="qr" viewBox={`0 0 ${drawn.n} ${drawn.n}`} role="img" aria-label="The code to join with a phone" shapeRendering="crispEdges"><path d={drawn.d} /></svg>;
}

/** Copies the link, to send it in a chat. Where the browser does not let a page copy, the link is shown and marked. */
function CopyLink({ link, strong = false }: { link: string; strong?: boolean }) {
  const [said, setSaid] = useState<"copied" | "by hand" | null>(null), field = useRef<HTMLInputElement>(null);
  useEffect(() => { if (said === "by hand") field.current?.select(); if (said !== "copied") return; const calm = setTimeout(() => setSaid(null), 4000); return () => clearTimeout(calm); }, [said]);
  const copy = async () => { try { await navigator.clipboard.writeText(link); setSaid("copied"); } catch { setSaid("by hand"); field.current?.select(); } };
  return <span className="copy-link">
    <button className={`switch${strong ? " strong" : ""}`} onClick={() => void copy()}><span role="status">{said === "copied" ? "Copied" : "Copy the link"}</span></button>
    {said === "by hand" && <input ref={field} className="search text-sm" readOnly value={link} aria-label="The link to join, to copy by hand" onFocus={(e) => e.target.select()} />}
  </span>;
}

/** What everybody in the room sees: how to join, who sings, and who is next. */
export function PartyScreen({ here, queue }: { here: PartyHere; queue: Queue }) {
  const { party, online, address } = here;
  if (!party) return null;
  const link = joinLink(address, party.code), alone = !queue.now, [next] = upNext(queue).filter((e) => e.wish);
  return <>
    {!alone && (queue.now!.who || next) && <div className="turns" role="status">
      {queue.now!.who && <p key={queue.now!.key} className="arrive">Now: <b>{queue.now!.who}</b></p>}
      {next && <p key={`next ${next.key}`} className="soft arrive">Next: <b>{next.who}</b>, {next.song.title}</p>}
    </div>}
    <div className="join" data-alone={alone}>
      {online ? <><Qr text={link} />{!alone && <CopyLink link={link} />}</> : null}
      <div>
        <p className="join-says">{alone ? "Pick the first song on your phone" : "Pick a song on your phone"}</p>
        <p className="join-code" aria-label={`The code is ${party.code.split("").join(" ")}`}>{party.code.slice(0, 3)}<span> </span>{party.code.slice(3)}</p>
        <p className="join-at">{plain(address)}/party</p>
        {!online && <p className="join-at soft">Phones cannot reach this Housetune, because it is not on the internet.</p>}
        {online && alone && <CopyLink link={link} />}
        {alone && party.guests.length > 0 && <p className="join-at">Here: {party.guests.join(", ")}</p>}
      </div>
    </div>
  </>;
}

/** Starting a party and ending it, beside the button for it. */
export function PartyMenu({ here, at, onStart, onClose }: { here: PartyHere; at: Place; onStart: () => void; onClose: () => void }) {
  const { party, online, address } = here, link = party ? joinLink(address, party.code) : "", [sure, setSure] = useState(false), [note, setNote] = useState<string | null>(null), [busy, setBusy] = useState(false);
  useEffect(() => { if (!sure) return; const calm = setTimeout(() => setSure(false), 5000); return () => clearTimeout(calm); }, [sure]);
  const does = (what: () => Promise<boolean>, then: () => void) => async () => { setBusy(true); const done = await what(); setBusy(false); if (done) then(); else setNote("That did not work. Try again in a moment."); };
  return (
    <Popup at={at} name="Party" onClose={onClose}>
      <div className="grid gap-3 py-1">
        <p className="font-semibold">{party ? "The party is on" : "Start a party"}</p>
        {party ? <>
          <p className="text-sm soft leading-relaxed">{party.guests.length ? `Here: ${party.guests.join(", ")}` : "Nobody has joined yet."}</p>
          {online && <>
            <Qr text={link} />
            <p className="text-sm soft leading-relaxed">Guests point their phone's camera at this, or you send them the link.</p>
            <CopyLink link={link} strong />
          </>}
          {!online && <p className="text-sm leading-relaxed">Phones cannot reach this Housetune yet, because it is not on the internet. On this computer you can try it: <a className="underline" href={link} target="_blank" rel="noreferrer">join in another tab</a>.</p>}
          <button className="switch justify-self-start" disabled={busy} onClick={sure ? does(here.end, onClose) : () => setSure(true)}>{sure ? "Yes, end it for everyone" : "End the party"}</button>
        </> : <>
          <p className="text-sm soft leading-relaxed">This screen plays the music and shows the words. Guests join with a code and pick songs on their phones. Everybody gets a turn.</p>
          <button className="switch strong justify-self-start" disabled={busy} onClick={() => { onStart(); void does(here.start, onClose)(); }}>{busy ? "One moment" : "Start"}</button>
        </>}
        {note && <p role="alert" className="text-sm" style={{ color: "var(--lamp)" }}>{note}</p>}
      </div>
    </Popup>
  );
}
