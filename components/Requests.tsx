"use client";
import { useEffect, useState } from "react";
import type { Asked } from "../lib/requests.ts";
import type { Song } from "../lib/songs.ts";
import { askedBy, songsAsked, type Is } from "../lib/who-asked.ts";
import { Icon } from "./Icon.tsx";
import { ask } from "./kept.ts";
import { Resting } from "./Resting.tsx";
import { Cover, Go } from "./Songs.tsx";
import type { Player } from "./usePlayer.ts";

const LOST = "That did not work. Is Housetune still running?";
const IS: Record<Is, [name: string, tag: string]> = { waiting: ["Waits for you", "waiting"], coming: ["On its way", "working"], failed: ["Could not be fetched", "failed"], here: ["In your music", "done"], refused: ["Not this time", "refused"] };
const day = (at: string) => new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "long" });

/** Who asked for which song, under People (D173). */
export function Requests({ player, go }: { player: Player; go: (path: string) => void }) {
  const [all, setAll] = useState<Asked[] | null>(null), [person, setPerson] = useState<string | null>(null), [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    let still = true;
    const look = () => void ask<{ requests: Asked[] }>("/api/requests").then((a) => { if (still && a) setAll(a.requests); });
    look(); const again = setInterval(look, 20_000);
    return () => { still = false; clearInterval(again); };
  }, []);
  const play = async (id: string) => { const song = await ask<Song>(`/api/songs/${id}`); setNote(song ? null : LOST); if (song) player.pick(song, { songs: [song], next: null, playlist: null, name: "songs they asked for" }); };
  const people = all ? askedBy(all) : [], one = people.some((p) => p.person === person) ? person : null, songs = all ? songsAsked(all, one) : [];
  return <section className="page" data-on="true" aria-label="Who asked for what"><div className="sheet asked-page">
    <Go to="/people" go={go} className="quiet inline-flex items-center gap-2 justify-self-start"><Icon name="back" size={18} />People</Go>
    <header className="head"><h1>Who asked for what</h1></header>
    {!all && <Resting rows={4} />}
    {all && !all.length && <p className="soft">Nobody asked for a song yet.</p>}
    {note && <p role="alert" style={{ color: "var(--lamp)" }}>{note}</p>}
    {people.length > 1 && <div className="asked-people" role="group" aria-label="Show the songs of">
      <button className="switch" aria-pressed={!one} onClick={() => setPerson(null)}>Everybody</button>
      {people.map((p) => <button key={p.person} className="switch" aria-pressed={one === p.person} onClick={() => setPerson(p.person)}>{p.who} <span className="soft">{p.many}</span></button>)}
    </div>}
    {songs.length > 0 && <ul className="asked-songs">{songs.map((s) => <li key={s.key}>
      <Cover song={{ id: s.song ?? "", cover: s.cover }} size={48} />
      <div className="min-w-0"><b className="block break-words">{s.name}</b><p className="soft text-sm">{s.by.map((b, i) => <span key={b.id}>{i > 0 && ", "}<span className="asked-who">{b.who}</span> on {day(b.at)}</span>)}</p></div>
      <span className="tag" data-is={IS[s.is][1]}>{IS[s.is][0]}</span>
      {s.is === "here" ? <button className="key" aria-label={`Play ${s.name}`} title="Play" onClick={() => void play(s.song!)}><Icon name="play" /></button> : s.is === "waiting" ? <Go to="/people" go={go} className="switch grid place-items-center">Answer</Go> : <span />}
    </li>)}</ul>}
  </div></section>;
}
