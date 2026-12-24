"use client";
import { useEffect, useState } from "react";
import { doing, stateOf, type Prepared, type Preparing as Listening } from "../lib/preparing.ts";
import { ask } from "./kept.ts";

type Learned = { on: boolean; before: number; after: number; lines: number; songs: number; learning: boolean; needs: { lines: number; songs: number } };
/** How far the timing of lyrics has taught itself. */
function Taught() {
  const [known, setKnown] = useState<Learned | null>(null);
  useEffect(() => { void ask<Learned>("/api/learning").then(setKnown); }, []);
  if (!known) return null;
  const { on, lines, songs, needs, before, after } = known, closer = Math.round((1 - after / before) * 100);
  return <p className="soft leading-relaxed py-1">{on ? `It teaches itself, too. From ${lines} lines in ${songs} songs it learned where a line starts, and is ${closer}% closer than before. When you move the lyrics of a song, it learns from that most of all.`
    : lines >= needs.lines && songs >= needs.songs ? `It teaches itself, too. It has looked at ${lines} lines in ${songs} songs, but was not better with it yet, so the fixed rule stays for now.`
    : `It teaches itself, too, from songs whose lyrics have good times. It has ${lines} lines so far, and starts with ${needs.lines} from ${needs.songs} songs.`}</p>;
}

/** Which songs are ready, which one is worked on, and which wait, in their order. */
function Progress({ of }: { of: Listening }) {
  const { now, next, done, ready, total, waiting } = of, wait = next.filter((s) => s.id !== now?.id);
  const list = (name: string, songs: Prepared[], count: number) => count > 0 && <details className="named"><summary>{name} ({count})</summary>
    <ol>{songs.map((s) => <li key={s.id}><span>{s.title}</span> <span className="soft">{s.artist}</span></li>)}{count > songs.length && <li className="soft">and {count - songs.length} more</li>}</ol></details>;
  return (
    <div className="progress">
      <p role="status">{stateOf(of)}</p>
      {total > 0 && ready < total && <progress max={total} value={ready} aria-label="Songs that are ready" />}
      {now && <p className="soft text-sm"><b>{now.title}</b>: {doing(now.step)}</p>}
      {list("Waiting", wait, waiting - (next.length - wait.length))}
      {list("Ready", done, ready)}
    </div>
  );
}

/** What the listening AI does, in the settings of the admin's side. In a file of its own, so listeners are not sent it. */
export function Preparing() {
  const [ears, setEars] = useState<Listening | null>(null), busy = !!ears?.waiting && !ears.away;
  useEffect(() => {
    let gone = false;
    const look = () => void ask<Listening>("/api/listen").then((a) => { if (!gone && a) setEars(a); });
    look();
    const again = busy ? setInterval(look, 4000) : undefined;
    return () => { gone = true; clearInterval(again); };
  }, [busy]);
  return !ears?.on ? null : (
    <div className="options">
      <h2>Preparing songs</h2>
      <p className="soft leading-relaxed">Housetune listens to each song once. It takes the singer out for karaoke, and finds when every word is sung. When nobody has published the words, it reads them in the video. New songs are prepared by themselves, and karaoke then starts at once. {ears.elsewhere ? "Another computer of yours is doing it just now" : "It happens on your own server"}, and nothing is sent anywhere else. It only takes memory while it works.</p>
      <Progress of={ears} />
      <Taught />
      {ears.left > ears.waiting && <button className="switch" onClick={() => void ask<Listening>("/api/listen", { method: "POST", body: "{}" }).then((a) => { if (a) setEars(a); })}>Prepare all of them now</button>}
    </div>
  );
}
