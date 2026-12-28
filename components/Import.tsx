"use client";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ACCEPT } from "../lib/formats.ts";
import type { Imported } from "../lib/imports.ts";
import type { Link, LinkState } from "../lib/links.ts";
import { SYNC } from "../lib/preparing.ts";
import { SOURCES, type Source } from "../lib/source.ts";
import { linksIn } from "../lib/youtube.ts";
import { ask, call, save, saved } from "./kept.ts";
import { Resting } from "./Resting.tsx";
import { SongRow } from "./Songs.tsx";
import { Removed, Twins } from "./Tidy.tsx";
import { Twice } from "./Twice.tsx";
import type { OpenMenu } from "./SongMenu.tsx";
import { saveFile } from "./save-file.ts";
import { usePages } from "./usePages.ts";
import type { Adding } from "./useAdding.ts";
import type { Player } from "./usePlayer.ts";

type Coming = { total: number; ready: number; notice: string | null };
type Now = { mark: string; here: number; coming: number; busy: boolean; synced: string; syncing: boolean };
type Props = { adding: Adding; player: Player; version: number; onSongs: () => void; onMenu: OpenMenu; onRemoved: (id: string) => void };
const FILMS = { small: ", played at 720p", waiting: ", its 720p copy is being made", failed: ", could not be made smaller" };
const TAGS: Record<LinkState, string> = { saved: "Not imported yet", waiting: "Waiting its turn", working: "Importing now", here: "In your music", failed: "Did not work" };
const LOST = "That did not work. Is Housetune still running?";
const day = (at: string) => new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

/** A search that finds nothing in one list may do so in the other. */
const Nothing = ({ of, other, onOther }: { of: string; other: string; onOther: () => void }) => <p className="soft py-3">Nothing here matches “{of}”. <button className="quiet underline" onClick={onOther}>Look in {other}</button></p>;

/** Everything that brings music in: where from, as what, and what came of it. */
export function Import({ adding, player, version, onSongs, onMenu, onRemoved }: Props) {
  const [from, setFrom] = useState<Source | "unsynced" | null>(null), [shows, setShows] = useState<"here" | "coming">("here"), [now, setNow] = useState<Now | null>(null), [turn, setTurn] = useState(0), [find, setFind] = useState(""), [waits, setWaits] = useState(false);
  const [text, setText] = useState(""), [note, setNote] = useState<string | null>(null), [sound, setSound] = useState(false);
  const picker = useRef<HTMLInputElement>(null), backup = useRef<HTMLInputElement>(null), here = useRef<number | null>(null);
  useEffect(() => { setSound(saved("import-as") === "sound"); }, []);

  // what is going on is asked often, and is small; the lists are only asked for again when something changed
  const look = useCallback(async () => {
    const answer = await ask<Now>("/api/links/now");
    if (!answer) return;
    setNow((before) => (before?.mark === answer.mark && before.busy === answer.busy && before.synced === answer.synced ? before : answer));
    if (here.current !== null && here.current !== answer.here) onSongs();
    here.current = answer.here;
  }, [onSongs]);
  useEffect(() => { void look(); }, [look, turn]);
  useEffect(() => {
    if (!now?.busy && !waits) return;
    const again = setInterval(() => void look(), now?.busy ? 1500 : 4000);
    return () => clearInterval(again);
  }, [now?.busy, waits, look]);
  const first = useRef<{ mark: string; synced: string } | null>(null);
  if (now && first.current === null) first.current = now;
  const mark = `${now && now.mark !== first.current?.mark ? now.mark : ""} ${turn}`, synced = now && now.synced !== first.current?.synced ? now.synced : "";
  const q = find.trim() || null;
  const links = usePages<Link, Coming>("/api/links", { only: "coming", q }, "links", (l) => l.id, { version: mark, wait: q ? 180 : 0, on: shows === "coming" });
  const songs = usePages<Imported, { counts: Record<Source, number>; unsynced: number }>("/api/imports", { from, q }, "songs", (s) => s.id, { version: `${version} ${mark} ${synced}`, wait: q ? 180 : 0, on: shows === "here" });
  const coming = links.rows ?? [], list = links.more, counts = songs.more?.counts, unsynced = songs.more?.unsynced ?? 0, brought = songs.rows;
  const some = !!brought?.some((s) => s.sync === "waiting" || s.sync === "working");
  useEffect(() => setWaits(some || !!now?.syncing), [some, now?.syncing]);

  const start = async (ids: string[] | null, more: { video?: boolean; sound?: boolean } = { sound }) => {
    const ok = await call("/api/links/import", { method: "POST", body: JSON.stringify({ ids, ...more }) }).then((r) => r.ok, () => false);
    setNote(ok ? null : LOST);
    if (ok && !more.video) setShows("coming");
    setTurn((n) => n + 1);
  };
  const keep = async (body: string, get: boolean) => {
    const answer = await call("/api/links", { method: "POST", body }).then((r) => r.json()).catch(() => null) as { added: number; already: number; unknown: string[]; ids: string[]; error?: string } | null;
    if (!answer || answer.error) { setNote(answer?.error ?? LOST); return; }
    if (get && answer.ids.length) await start(answer.ids); else { if (answer.added) setShows("coming"); setTurn((n) => n + 1); }
    setNote([!get && answer.added && `${answer.added} saved.`, answer.already && `${answer.already} already saved.`,
      answer.unknown.length && `Not a link to one song: ${answer.unknown.join(", ")}`].filter(Boolean).join(" ") || (answer.ids.length ? null : "No links were found in that."));
    if (answer.ids.length) { setText(""); setFind(""); }
  };
  const remove = async (id: string) => {
    const answer = await call(`/api/links/${id}`, { method: "DELETE" }).catch(() => null);
    setNote(answer?.ok ? null : (await answer?.json().catch(() => null))?.error ?? LOST);
    setTurn((n) => n + 1);
  };

  const found = useMemo(() => linksIn(text), [text]), videos = found.ids.length - found.music.length;
  const seen = [found.music.length && `${found.music.length} from YouTube Music, as sound`, videos && `${videos} from YouTube, ${sound ? "as sound" : "with video"}`].filter(Boolean).join(", ");
  const all = counts ? Object.values(counts).reduce((s, n) => s + n, 0) : null, failed = links.failed || songs.failed;
  return (
    <section className="page" data-on="true" aria-label="Import">
      <div className="sheet">
        <header className="head"><h1>Import</h1></header>

        <form className="paste" onSubmit={(e: FormEvent) => { e.preventDefault(); if (found.ids.length) void keep(text, true); else setNote("No links were found in that."); }}>
          <textarea className="field" rows={3} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} placeholder="Paste links from YouTube or YouTube Music, one or many" aria-label="Links to import" />
          <div className="paste-row">
            <div className="segments" role="radiogroup" aria-label="What comes from a YouTube link">
              {[[false, "Sound and video"], [true, "Only the sound"]].map(([is, says]) => (
                <label key={String(says)}><input type="radio" name="as" checked={sound === is} onChange={() => { setSound(is as boolean); save("import-as", is ? "sound" : "video"); }} /><span>{says}</span></label>))}
            </div>
            <p className="soft text-sm flex-1" role="status">{seen}</p>
            <button type="button" className="quiet" hidden={!found.ids.length} onClick={() => void keep(text, false)}>Only save the links</button>
            <button className="switch strong" disabled={!text.trim()}>Import</button>
          </div>
        </form>
        <p className="soft text-sm">For personal use only, never commercial. YouTube’s terms may still ask for permission to download.</p>

        <div className="other-ways">
          <button className="switch" disabled={adding.adding} onClick={() => picker.current?.click()}>Add files from this device</button>
          <button className="switch" disabled={adding.scanning} title="Finds what was added, changed or taken away in it" onClick={() => void adding.watch(true)}>Check the music folder</button>
          <span className="soft text-sm">Files can also be dropped anywhere on Housetune.</span>
          <input ref={picker} type="file" multiple accept={ACCEPT} hidden aria-label="Choose songs to add"
            onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ""; void adding.add(files); }} />
        </div>
        <p role="status" className="break-words" style={{ color: "var(--lamp)" }}>{failed ? "Housetune does not answer just now. It is asked again by itself." : note ?? adding.status ?? list?.notice}</p>
        {adding.problems.length > 0 && (
          <div role="alert" className="py-1">
            <ul className="max-h-40 overflow-y-auto">{adding.problems.map((p) => <li key={p} className="break-words">{p}</li>)}</ul>
            <button className="quiet underline" onClick={adding.dismiss}>Dismiss</button>
          </div>
        )}

        <Twins player={player} version={`${version} ${mark}`} onRemoved={onRemoved} />

        <Removed version={`${version} ${mark}`} onBack={onSongs} />
        <details className="named backup"><summary>Backup of your links</summary>
          <p className="soft py-1 leading-relaxed">One small file with every link, title and author. It brings your links back if the server is ever lost.</p>
          <div className="flex flex-wrap items-center gap-3 py-2">
            <button className="switch" disabled={!list?.total} onClick={() => void saveFile("/api/links/export", "housetune-links.json").then((ok) => setNote(ok ? null : "The file could not be saved. Is Housetune still running?"))}>Save the file</button>
            <button className="switch" onClick={() => backup.current?.click()}>Restore from a file</button>
          </div>
        </details>
        <input ref={backup} type="file" accept=".json,.txt" hidden aria-label="Choose an exported links file"
          onChange={async (e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) await keep(await file.text(), false); }} />

        <input className="search finds" type="search" placeholder="Search what you imported" aria-label="Search what you imported" value={find} onChange={(e) => setFind(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") setFind(""); }} />
        <div className="tabs" role="tablist" aria-label="What is listed">
          {([["here", "In your music", q ? null : all], ["coming", "Not in it yet", q ? null : now?.coming]] as const).map(([is, says, many]) => (
            <button key={is} role="tab" aria-selected={shows === is} onClick={() => setShows(is)}>{says}{many !== null && many !== undefined && <span>{many}</span>}</button>))}
        </div>

        {shows === "coming" && <section role="tabpanel" className="coming" aria-label="Links that are not in your music yet">
          {!q && (list?.ready ?? 0) > 1 && <header><p className="soft">Saved, and waiting for you.</p><button className="switch" onClick={() => void start(null)}>Import all {list!.ready}</button></header>}
          {!links.rows && !failed && <Resting rows={4} square={0} />}
          {links.rows?.length === 0 && (q ? <Nothing of={q} other="In your music" onOther={() => setShows("here")} /> : <p className="soft py-3 leading-relaxed">Nothing is waiting. Links you paste stand here until their songs are in your music.</p>)}
          <ul>{coming.map((l) => (
            <li key={l.id} data-is={l.state}>
              <span className="min-w-0">
                <a className="block truncate font-semibold hover:underline" href={l.url} target="_blank" rel="noreferrer">{l.title ?? (l.looking ? "Looking up its name" : l.url)}</a>
                <span className="soft block truncate text-sm">{l.author ? `${l.author}, ` : ""}{l.music ? SOURCES.music : SOURCES.youtube}</span>
                <span className="tagged"><b className="tag" data-is={l.state}>{TAGS[l.state]}</b>{l.problem && <span className="soft text-sm">{l.problem}</span>}</span>
              </span>
              {(l.state === "saved" || l.state === "failed") && <span className="flex items-center gap-3">
                <button className="switch" aria-label={`Import ${l.title ?? l.url}`} onClick={() => void start([l.id])}>{l.state === "failed" ? "Try again" : "Import"}</button>
                <Twice of={l.title ?? l.url} className="quiet" asks="Remove it?" onYes={() => void remove(l.id)} />
              </span>}
            </li>))}</ul>
          {links.next && <div ref={links.end}><Resting rows={2} square={0} /></div>}
        </section>}

        {shows === "here" && <section role="tabpanel" aria-label="What was brought in">
          {!brought && !failed && <Resting rows={4} />}
          {brought && all === 0 && (q ? <Nothing of={q} other="Not in it yet" onOther={() => setShows("coming")} /> : <p className="soft py-3 leading-relaxed">Nothing yet. What you import is listed here, with where it came from and what kind of file it is.</p>)}
          {brought && !!all && <>
            <div className="chips" role="group" aria-label="Show only some of them">
              <button aria-pressed={!from} onClick={() => setFrom(null)}>All <span>{all}</span></button>
              {(Object.keys(SOURCES) as Source[]).filter((s) => counts![s]).map((s) => <button key={s} aria-pressed={from === s} onClick={() => setFrom(from === s ? null : s)}>{SOURCES[s]} <span>{counts![s]}</span></button>)}
              {(unsynced > 0 || from === "unsynced") && <button aria-pressed={from === "unsynced"} onClick={() => setFrom(from === "unsynced" ? null : "unsynced")}>Lyrics not synced <span>{unsynced}</span></button>}
            </div>
            {from === "unsynced" && !brought.length && <p className="soft py-3">Every song’s lyrics are synced.</p>}
            <div className="brought">{brought.map((s) => {
              const link = s.link, video = link?.video;
              return (
                <SongRow key={s.id} song={s} current={s.id === player.song?.id} playing={player.playing} onMenu={onMenu} onPick={() => player.pick(s, { songs: brought, next: null, playlist: null, name: "your imports" })}
                  under={<span className="origin soft text-sm"><b>{SOURCES[s.source]}</b><span>{s.type}</span>{s.film && <span>{s.film.size}{s.type.endsWith("video") ? "" : " video"}{s.film.as && FILMS[s.film.as]}</span>}<span>{day(s.added)}</span>
                    {s.sync && <b className="tag" data-is={s.sync}>{SYNC[s.sync]}</b>}
                    {(video === "waiting" || video === "working") && <b className="tag" data-is={video} role="status">{video === "working" ? "Getting the video" : "Waiting for its video"}</b>}</span>}>
                  {(video === "none" || video === "failed") && <button className="quiet text-sm getting" aria-label={`Get the video of ${s.title}`} title={link!.problem ?? "Fetches its picture too, to play behind the lyrics"} onClick={() => void start([link!.id], { video: true })}>{video === "failed" ? "Try the video again" : "Get video"}</button>}
                </SongRow>);
            })}</div>
            {songs.next && <div ref={songs.end}><Resting rows={3} /></div>}
          </>}
        </section>}
      </div>
    </section>
  );
}
