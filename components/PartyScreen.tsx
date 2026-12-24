"use client";
import { useEffect, useMemo, useState } from "react";
import { upNext, type Queue } from "../lib/queue.ts";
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

/** What everybody in the room sees: how to join, who sings, and who is next. */
export function PartyScreen({ here, queue }: { here: PartyHere; queue: Queue }) {
  const { party, online, address } = here;
  if (!party) return null;
  const alone = !queue.now, [next] = upNext(queue).filter((e) => e.wish);
  return <>
    {!alone && (queue.now!.who || next) && <div className="turns" role="status">
      {queue.now!.who && <p key={queue.now!.key} className="arrive">Now: <b>{queue.now!.who}</b></p>}
      {next && <p key={`next ${next.key}`} className="soft arrive">Next: <b>{next.who}</b>, {next.song.title}</p>}
    </div>}
    <div className="join" data-alone={alone}>
      {online && <Qr text={`${address}/party/${party.code}`} />}
      <div>
        <p className="join-says">{alone ? "Pick the first song on your phone" : "Pick a song on your phone"}</p>
        <p className="join-code" aria-label={`The code is ${party.code.split("").join(" ")}`}>{party.code.slice(0, 3)}<span> </span>{party.code.slice(3)}</p>
        <p className="join-at">{plain(address)}/party</p>
        {alone && party.guests.length > 0 && <p className="join-at">Here: {party.guests.join(", ")}</p>}
      </div>
    </div>
  </>;
}

/** Starting a party and ending it, beside the button for it. */
export function PartyMenu({ here, at, onStart, onClose }: { here: PartyHere; at: Place; onStart: () => void; onClose: () => void }) {
  const { party, online, address } = here, [sure, setSure] = useState(false), [note, setNote] = useState<string | null>(null), [busy, setBusy] = useState(false);
  useEffect(() => { if (!sure) return; const calm = setTimeout(() => setSure(false), 5000); return () => clearTimeout(calm); }, [sure]);
  const does = (what: () => Promise<boolean>, then: () => void) => async () => { setBusy(true); const done = await what(); setBusy(false); if (done) then(); else setNote("That did not work. Try again in a moment."); };
  return (
    <Popup at={at} name="Party" onClose={onClose}>
      <div className="grid gap-3 py-1">
        <p className="font-semibold">{party ? "The party is on" : "Start a party"}</p>
        {party ? <>
          <p className="text-sm soft leading-relaxed">{party.guests.length ? `Here: ${party.guests.join(", ")}` : "Nobody has joined yet."}</p>
          {!online && <p className="text-sm leading-relaxed">Phones cannot reach this Housetune yet, because it is not on the internet. On this computer you can try it: <a className="underline" href={`${address}/party/${party.code}`} target="_blank" rel="noreferrer">join in another tab</a>.</p>}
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
