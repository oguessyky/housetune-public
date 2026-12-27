"use client";
import { useEffect, useState } from "react";
import { doing, looksAgain, shortly, stateOf, whoDoes, type Prepared, type Preparing as Listening } from "../lib/preparing.ts";
import { Fold } from "./Fold.tsx";
import { ask } from "./kept.ts";
import { saveFile } from "./save-file.ts";

type Learned = { on: boolean; before: number; after: number; lines: number; songs: number; learning: boolean; needs: { lines: number; songs: number } };
/** How far the timing of lyrics has taught itself. */
function Taught() {
  const [known, setKnown] = useState<Learned | null>(null);
  useEffect(() => { void ask<Learned>("/api/learning").then(setKnown); }, []);
  if (!known) return null;
  const { on, lines, songs, needs, before, after } = known, closer = Math.round((1 - after / before) * 100);
  return <p className="soft text-sm py-1">{on ? `It learned the timing of lyrics from ${songs} of your songs: ${closer}% closer than before.`
    : lines >= needs.lines && songs >= needs.songs ? `It learns the timing of lyrics from your songs. ${songs} were not enough to be better yet.`
    : `It learns the timing of lyrics from your songs: ${lines} of ${needs.lines} lines so far.`}</p>;
}

/** Which songs are ready, which are worked on, and which wait, in their order. */
function Progress({ of }: { of: Listening }) {
  const { now, next, done, ready, total, waiting } = of, wait = next.filter((s) => !now.some((n) => n.id === s.id));
  const list = (name: string, songs: Prepared[], count: number) => count > 0 && <details className="named"><summary>{name} ({count})</summary>
    <ol>{songs.map((s) => <li key={s.id}><span>{s.title}</span> <span className="soft">{s.artist}</span></li>)}{count > songs.length && <li className="soft">and {count - songs.length} more</li>}</ol></details>;
  return (
    <div className="progress">
      <p role="status">{stateOf(of)}</p>
      {total > 0 && ready < total && <progress max={total} value={ready} aria-label="Songs that are ready" />}
      {now.map((s) => <p key={s.id} className="soft text-sm"><b>{s.title}</b>: {doing(s.step)}{whoDoes(now, s)}</p>)}
      {list("Waiting", wait, waiting - (next.length - wait.length))}
      {list("Ready", done, ready)}
    </div>
  );
}

/** What the listening AI does, in the settings of the admin's side. In a file of its own, so listeners are not sent it. */
export function Preparing() {
  const [ears, setEars] = useState<Listening | null>(null), [saving, setSaving] = useState<"now" | "failed" | null>(null), busy = looksAgain(ears);
  useEffect(() => {
    let gone = false;
    const look = () => void ask<Listening>("/api/listen").then((a) => { if (!gone && a) setEars(a); });
    look();
    const again = busy ? setInterval(look, 4000) : undefined;
    return () => { gone = true; clearInterval(again); };
  }, [busy]);
  return !ears?.on ? null : (
    <Fold name="Preparing songs" state={shortly(ears)}>
      <p className="soft leading-relaxed">Each new song is listened to once, for its lyrics and for karaoke. It never leaves your own computers.</p>
      <Progress of={ears} />
      <Taught />
      {ears.left > ears.waiting && <button className="switch" onClick={() => void ask<Listening>("/api/listen", { method: "POST", body: "{}" }).then((a) => { if (a) setEars(a); })}>Prepare all of them now</button>}
      <div className="py-2"><button className="switch" disabled={saving === "now"} onClick={() => { setSaving("now"); void saveFile("/api/learning/copy", "housetune-heard.jsonl.gz").then((ok) => setSaving(ok ? null : "failed")); }}>{saving === "now" ? "Getting it ready" : "Save what it heard"}</button>
        {saving === "failed" && <p role="alert" className="text-sm pt-2" style={{ color: "var(--lamp)" }}>It could not be saved. Is Housetune still running?</p>}
        <p className="soft text-sm pt-2">The words heard in your songs, and when. No names of people, passwords or music are in it.</p></div>
    </Fold>
  );
}
