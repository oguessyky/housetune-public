"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { Hole } from "../lib/check.ts";
import { addAfter, move, rowsOf, sayTime, setText, stillThere, tap, textOf, timeOf, without, type Reach, type Row } from "../lib/edit-lines.ts";
import { MOST_LETTERS, parseLyrics } from "../lib/lrc.ts";
import { byHand } from "../lib/own-lyrics.ts";
import { Reading } from "../lib/reading.ts";
import type { Editing } from "../lib/words.ts";
import { ADMIN } from "../lib/side.ts";
import type { Mine } from "../lib/fixes.ts";
import { drafts, opens, type Work } from "./drafts.ts";
import { Icon } from "./Icon.tsx";
import { ask, call, calm } from "./kept.ts";
import { LinesFilm } from "./LinesFilm.tsx";
import { PartAgain } from "./PartAgain.tsx";
import { Report } from "./Report.tsx";
import { Resting } from "./Resting.tsx";
import { Cover } from "./Songs.tsx";
import type { Player } from "./usePlayer.ts";
import { useNow } from "./Words.tsx";

type Props = { id: string; player: Player; go: (path: string) => void; /** They were saved. */ onWritten: () => void };
/** How it is worked on: line by line, by tapping along, or as one text. */
type Way = "lines" | "tap" | "text";
type Says = Record<number, { sure: boolean | null; heard?: string }>;

const LATE = 0.12;         // seconds from a line's start until a finger is down
const STEPS = [[-0.5, "−0.5"], [-0.1, "−0.1"], [0.1, "+0.1"], [0.5, "+0.5"]] as const;
const REACH: [Reach, string][] = [["one", "This line"], ["on", "From here on"], ["all", "All lines"]];
const WAYS: [Way, string][] = [["lines", "Line by line"], ["tap", "Tap along"], ["text", "As one text"]];
const FROM: Record<string, string> = { own: ADMIN ? "You wrote these." : "Put right by hand.", file: "From the song’s own file.", lrclib: "Published words, from a lyrics site.", video: "Read from the song’s video, so a sign may be wrong.", heard: "Written down by listening, so some words may be wrong." };
const LOST = "They could not be saved. Is Housetune still running?";
const lines = (n: number) => (n === 1 ? "1 line" : `${n} lines`);

/** Where a song's lyrics are written, checked and put in time (D143). What the admin saves is there for everybody; what invited people change waits for the admin (D145). */
export function LyricsPage({ id, player, go, onWritten }: Props) {
  const [is, setIs] = useState<Editing | null>(null), [failed, setFailed] = useState<"gone" | "lost" | null>(null), [turn, setTurn] = useState(0);
  const [work, setWork] = useState<Work | null>(null), [says, setSays] = useState<Says>({}), [sounds, setSounds] = useState<Record<string, string>>({});
  const [way, setWay] = useState<Way>("lines"), [on, setOn] = useState<number | null>(null), [reach, setReach] = useState<Reach>("one"), [checks, setChecks] = useState(true), [note, setNote] = useState<string | null>(null), [busy, setBusy] = useState(false), [sureBack, setSureBack] = useState(false), [skipped, setSkipped] = useState<number[]>([]), [fix, setFix] = useState<{ id: string; who: string; words: boolean } | null>(null), [mine, setMine] = useState<Mine[]>([]), [telling, setTelling] = useState(false), [picking, setPicking] = useState(false);
  const list = useRef<HTMLOListElement>(null), focus = useRef<{ id: number; at: number } | null>(null), pending = useRef<number | null>(null), reading = useRef(new Reading()), stays = useRef<{ row: Row; place: number; open: boolean; /** Which line it is now, and where on the screen it stood. */ now?: { id: number; top: number } } | null>(null), work_ = useRef(work);
  work_.current = work;
  const topOf = useCallback((row: number) => list.current?.querySelector(`[data-row="${row}"]`)?.getBoundingClientRect().top, []);

  useEffect(() => {
    let still = true, again: ReturnType<typeof setTimeout>;
    const look = () => void call(`/api/songs/${id}/lyrics/check`).then(async (r) => {
      if (!still) return;
      if (r.status === 404) { setFailed("gone"); return; }
      if (!r.ok) throw new Error(String(r.status));
      const got = await r.json() as Editing;
      if (!still) return;
      if (got.looking) again = setTimeout(look, 2500);
      const rows = rowsOf(parseLyrics(got.raw ?? ""), got.shift), kept = drafts.get(id), raw = `${got.shift} ${got.raw}`;
      setFailed(null); setIs(got); setChecks(got.source !== "own");
      setSays(Object.fromEntries(rows.map((r, i) => [r.id, got.lines[i] ?? { sure: null }])));
      const to = opens.get(id), saved = stays.current; opens.delete(id);
      if (saved) { const there = stillThere(rows, saved.row, saved.place); if (there) { saved.now = { id: there.id, top: topOf(saved.row.id) ?? 0 }; setOn(saved.open ? there.id : null); } else { stays.current = null; setOn(null); } }
      if (to?.fix) setFix({ id: to.fix.id, who: to.fix.who, words: !!to.fix.raw }); else if (kept?.fix) setFix(kept.fix);
      if (to?.fix?.raw) {      // what somebody suggested is there as if it was typed, so Undo shows what it was before
        const theirs = rowsOf(parseLyrics(to.fix.raw), 0), old = new Map(rows.map((r) => [r.text, got.lines[r.id]])), mine = kept?.raw === raw ? [...kept.before, kept.rows] : [rows], made: Work = { raw, rows: theirs, before: mine, fix: { id: to.fix.id, who: to.fix.who, words: true } };
        drafts.set(id, made); setWork(made); setSays(Object.fromEntries(theirs.map((r) => [r.id, old.get(r.text) ?? { sure: null }])));
      } else setWork((w) => (kept?.raw === raw ? kept : w?.raw === raw ? w : { raw, rows, before: [] }));
      if (to?.at !== undefined) { const at = to.at, there = (to.fix?.raw ? rowsOf(parseLyrics(to.fix.raw), 0) : rows).findLast((r) => r.time !== null && r.time <= at + 0.3); if (there) { setOn(there.id); setTimeout(() => show(there.id), 300); } }
      if (!ADMIN) void ask<{ fixes: Mine[] }>(`/api/songs/${id}/lyrics/fix`).then((a) => { if (still && a) setMine(a.fixes); });
      else void ask<{ sounds: Record<string, string> }>(`/api/songs/${id}/lyrics/sounds`).then((a) => { if (still && a) setSounds(a.sounds); });
    }).catch(() => { if (still) { setFailed("lost"); again = setTimeout(look, 4000); } });
    look();
    return () => { still = false; clearTimeout(again); };
  }, [id, turn]);

  useLayoutEffect(() => {      // it was saved and loaded again: the line that was worked on stands where it stood, whatever came or went above it
    const was = stays.current?.now;
    if (!was) return;
    const page = list.current?.closest(".page"), top = topOf(was.id);
    if (page && top !== undefined) page.scrollTop += top - was.top;
    stays.current = null;
  }, [work, topOf]);

  const rows = work?.rows ?? null, changed = !!work?.before.length;
  const put = useCallback((change: (rows: Row[]) => Row[]) => {
    if (stays.current) return;      // it is loaded again, for a moment
    setNote(null); setSureBack(false);
    setWork((w) => {
      const now = w && change(w.rows);
      if (!w || !now || now === w.rows) return w;
      const made = { ...w, rows: now, before: [...w.before.slice(-199), w.rows] };
      drafts.set(id, made);
      return made;
    });
  }, [id]);
  const undo = () => setWork((w) => { if (!w?.before.length) return w; const made = { ...w, rows: w.before.at(-1)!, before: w.before.slice(0, -1) }; if (made.before.length) drafts.set(id, made); else drafts.delete(id); return made; });

  // ---- the song beside it
  const here = player.song?.id === id, playing = here && player.playing, { heard, seek, toggle, pick } = player;
  const timed = useMemo(() => (rows ?? []).filter((r): r is Row & { time: number } => r.time !== null), [rows]), at = useNow(here ? timed : null, heard, 0), now = timed[at]?.id ?? null;
  const playFrom = useCallback((time: number) => {
    if (!is) return;
    reading.current.over();
    if (here) { seek(time); if (!player.playing) void toggle(); } else { pending.current = time; pick(is.song, { songs: [is.song], next: null, playlist: null }); }
  }, [is, here, seek, toggle, pick, player.playing]);
  useEffect(() => { if (here && player.length && pending.current !== null) { seek(pending.current); pending.current = null; } }, [here, player.length, seek]);
  const show = useCallback((row: number, how: ScrollLogicalPosition = "center") => { list.current?.querySelector(`[data-row="${row}"]`)?.scrollIntoView({ block: how, behavior: calm() ? "auto" : "smooth" }); }, []);
  useEffect(() => {      // the list goes with the song, until somebody looks or writes elsewhere
    if (now === null || !playing || way === "text" || reading.current.left(performance.now()) || document.activeElement?.closest(".line-text, .line-at")) return;
    show(now);
  }, [now, playing, way, show]);

  // ---- tapping along
  const next = useMemo(() => { if (!rows) return null; const i = rows.findIndex((r) => r.id === on); return rows.slice(Math.max(0, i)).find((r) => r.text)?.id ?? null; }, [rows, on]);
  const start = useCallback(() => {
    const all = work_.current?.rows, i = all?.findIndex((r) => r.id === next) ?? -1;
    if (!all || i < 0 || next === null || !here) return;
    put((r) => tap(r, next, heard() - LATE));
    const then = all.slice(i + 1).find((r) => r.text)?.id;
    if (then !== undefined) { setOn(then); setTimeout(() => show(then), 0); } else { setOn(null); setWay("lines"); setNote("That was the last line. Listen once more, then save."); }
  }, [next, here, put, heard, show]);
  useEffect(() => {
    if (way !== "tap") return;
    const press = (e: globalThis.KeyboardEvent) => { if (e.key !== "Enter" || e.repeat || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest("button, a, input, textarea, select, [popover]")) return; e.preventDefault(); start(); };
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  }, [way, start]);
  const choose = (to: Way) => { setWay(to); setNote(null); if (to === "tap") { const from = on ?? now ?? rows?.find((r) => r.text)?.id ?? null; setOn(from); if (from !== null) setTimeout(() => show(from), 0); } };

  // ---- what to look at
  const holes = useMemo(() => (is?.holes ?? []).filter((h) => !skipped.includes(h.from) && !timed.some((r) => r.text && r.time > h.from - 1 && r.time < h.to - 0.3)), [is, timed, skipped]);
  const doubt = useCallback((r: Row) => checks && says[r.id]?.sure === false, [checks, says]);
  const toCheck = useMemo(() => [...(rows ?? []).filter(doubt).map((r) => ({ key: `row ${r.id}`, at: r.time ?? 0, row: r.id as number | null })), ...holes.map((h) => ({ key: `hole ${h.from}`, at: h.from, row: null }))].sort((a, b) => a.at - b.at), [rows, holes, doubt]);
  const looked = useRef<string | null>(null);
  const nextCheck = () => {
    const i = toCheck.findIndex((c) => c.key === looked.current), to = toCheck[(i + 1) % toCheck.length];
    if (!to) return;
    looked.current = to.key; setOn(to.row); setWay("lines"); reading.current.touched(performance.now());
    setTimeout(() => list.current?.querySelector(`[data-key="${to.key}"]`)?.scrollIntoView({ block: "center", behavior: calm() ? "auto" : "smooth" }), 0);
  };
  const right = (row: number) => setSays((s) => ({ ...s, [row]: { sure: true } }));

  // ---- writing
  const write = (row: Row, typed: string) => {
    setSays((s) => (typed === row.text ? s : { ...s, [row.id]: { sure: null } }));
    const [first, ...more] = typed.split(/\r?\n/);
    if (!more.length) { put((r) => setText(r, row.id, first)); return; }
    put((r) => { let all = setText(r, row.id, first.trim()), under = row.id; for (const text of more.map((t) => t.trim()).filter(Boolean)) [all, under] = addAfter(all, under, text, null); return all; });
  };
  const add = (under: number | null, text = "", time: number | null = null) => {
    const made = addAfter(work_.current?.rows ?? [], under, text, time);
    put(() => made[0]); setOn(made[1]); focus.current = { id: made[1], at: 0 };
  };
  const onKey = (row: Row, i: number) => (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const box = e.currentTarget, there = box.selectionStart;
    if (e.nativeEvent.isComposing) return;            // a Japanese or Chinese word is being chosen
    if (e.key === "Enter") { e.preventDefault(); const rest = row.text.slice(there).trim(); if (there && rest) { const made = addAfter(setText(rows!, row.id, row.text.slice(0, there).trim()), row.id, rest, null); put(() => made[0]); setOn(made[1]); focus.current = { id: made[1], at: 0 }; } else add(row.id); }
    if (e.key === "Backspace" && !row.text && rows!.length > 1) { e.preventDefault(); put((r) => without(r, row.id)); const to = rows![i - 1] ?? rows![1]; setOn(to.id); focus.current = { id: to.id, at: to.text.length }; }
    if (e.key === "ArrowUp" && there === 0 && i) { e.preventDefault(); focusOn(rows![i - 1].id, 0); }
    if (e.key === "ArrowDown" && there === row.text.length && i < rows!.length - 1) { e.preventDefault(); focusOn(rows![i + 1].id, rows![i + 1].text.length); }
  };
  const focusOn = (row: number, at: number) => { const box = list.current?.querySelector<HTMLTextAreaElement>(`[data-row="${row}"] .line-text`); box?.focus(); box?.setSelectionRange(at, at); };
  useEffect(() => { if (focus.current) { focusOn(focus.current.id, focus.current.at); focus.current = null; } }, [rows]);

  /** Loads them again, and stays at the line that is open, or else at the first one in sight. */
  const again = () => {
    const all = rows ?? [], open = all.find((r) => r.id === on), from = list.current?.closest(".page")?.getBoundingClientRect().top ?? 0, row = open ?? all.find((r) => (topOf(r.id) ?? -1) >= from);
    stays.current = row && list.current ? { row, place: all.indexOf(row), open: !!open } : null;
    drafts.delete(id); reading.current.touched(performance.now());
    if (!stays.current) setOn(null);
    setWork((w) => w && { ...w, raw: null, before: [] }); setTurn((n) => n + 1);
  };
  const save = async (method: "PUT" | "DELETE") => {
    if (method === "DELETE" && !sureBack) { setSureBack(true); return; }
    setBusy(true);
    const answer = await call(`/api/songs/${id}/lyrics`, { method, ...(method === "PUT" && { body: JSON.stringify({ text: textOf(rows!) }) }) }).then((r) => r.json() as Promise<{ error?: string }>).catch(() => null);
    setBusy(false); setSureBack(false);
    if (!answer || answer.error) { setNote(answer?.error ?? LOST); return; }
    if (method === "PUT" && fix) { void call(`/api/fixes/${fix.id}`, { method: "POST", body: JSON.stringify({ answer: "done" }) }).catch(() => null); setFix(null); }      // the one it came from is answered with it
    again(); onWritten();
    setNote(method === "DELETE" ? "The found ones are back." : "Saved. Everybody sees them now.");
  };

  const suggest = async () => {
    setBusy(true);
    const answer = await call(`/api/songs/${id}/lyrics/fix`, { method: "POST", body: JSON.stringify({ text: textOf(rows!) }) }).then((r) => r.json() as Promise<{ fixes?: Mine[]; error?: string }>).catch(() => null);
    setBusy(false);
    if (!answer?.fixes) { setNote(answer?.error ?? "They could not be sent. Try again in a moment."); return; }
    setMine(answer.fixes); again();
    setNote("Sent. They are there for everybody once they are looked at.");
  };
  const wait = mine.find((m) => m.state === "waiting" && m.kind === "words"), lineOf = (row: number | null) => rows?.find((r) => r.id === row) ?? null;
  const touched = () => reading.current.touched(performance.now());
  if (failed === "gone") return <section className="page" data-on="true" aria-label="Edit lyrics"><div className="sheet"><header className="head"><h1>Edit lyrics</h1></header><p className="soft">{ADMIN ? "This song is not in your music any more." : "This song is not here any more."}</p></div></section>;
  const some = !!rows?.length, words = rows?.filter((r) => r.text).length ?? 0;
  return (
    <section className="page" data-on="true" aria-label="Edit lyrics" onWheel={touched} onTouchMove={touched}>
      <div className="sheet lines-sheet" data-film={!!is?.song.video}>
        <header className="lines-head">
          <button className="key" aria-label="Back" title="Back" onClick={() => { if (history.length > 1) history.back(); else go("/music"); }}><Icon name="back" /></button>
          {is && <Cover song={is.song} size={56} />}
          <div className="min-w-0"><h1 className="line-title">{is?.song.title ?? "Edit lyrics"}</h1><p className="soft truncate">{is?.song.artist}</p></div>
        </header>
        {!is || !rows ? failed ? <p role="alert" style={{ color: "var(--lamp)" }}>The lyrics could not be loaded. It is tried again by itself.</p> : <Resting rows={8} square={0} /> : <>
          {is.song.video && <LinesFilm id={id} player={player} here={here} line={(playing ? lineOf(now) : lineOf(on) ?? lineOf(now))?.text ?? ""} at={playing ? null : lineOf(on)?.time ?? null} onPlay={playFrom} />}
          {fix && <p className="lines-asked"><span>{fix.words ? `${fix.who} suggests these. Save makes them the lyrics, and Undo shows what is there now.` : `${fix.who} said that something is wrong here. Save what you put right, and it is answered.`}</span></p>}
          {wait && <p className="lines-asked"><span>What you suggested waits for an answer.</span> <button className="quiet" onClick={() => void ask<{ fixes: Mine[] }>(`/api/fixes/${wait.id}`, { method: "DELETE" }).then((a) => { if (a) setMine(a.fixes.filter((m) => m.song === id)); })}>Take it back</button></p>}
          <div className="lines-top" hidden={picking}>
            <div className="segments" role="radiogroup" aria-label="How to work on them">
              {WAYS.map(([to, name]) => <label key={to}><input type="radio" name="way" checked={way === to} disabled={to === "tap" && !words} onChange={() => choose(to)} /><span>{name}</span></label>)}
            </div>
            <p className="soft text-sm">{some ? FROM[is.source] : is.listening || is.looking ? "Housetune is still looking for the words of this song." : "No lyrics yet. Paste them as one text, or add a line."}{some && is.listening && " Housetune still listens to it, so more is known soon."}</p>
          </div>
          {!picking && way !== "text" && <div className="lines-check" role="status">
            {toCheck.length > 0 ? <><p><b>{toCheck.length}</b> {toCheck.length === 1 ? "place" : "places"} to check: a line sounded different, or one is missing.</p><button className="switch" onClick={nextCheck}>Show the next one</button></>
              : is.source === "own" && !checks ? <><p className="soft">You wrote these, so nothing is marked.</p><button className="quiet" onClick={() => setChecks(true)}>Check them all the same</button></>
              : some && rows.some((r) => says[r.id]?.sure) ? <p className="soft">What was heard fits every line that could be checked.</p> : some && <p className="soft">These lines could not be checked: too little was heard.</p>}
            {ADMIN && !changed && timed.length > 0 && <button className="quiet" onClick={() => { setNote(null); setPicking(true); }}>Listen to a part again</button>}
          </div>}

          {picking ? <PartAgain lines={timed} near={lineOf(on)?.time ?? (here ? heard() : null)} now={here ? lineOf(now)?.time : null} onPlay={playFrom} to={`/api/songs/${id}/lyrics/fix`} onClose={() => setPicking(false)}
            onSent={() => { setPicking(false); setNote("Housetune listens to that part again. What it finds comes under Reports."); }} />
          : way === "text" ? <AsText rows={rows} onUse={(text) => {
            const made = byHand(text, textOf(rows));
            if (!made) { setNote("There are no words in that, or far too many."); return; }
            const old = new Map(rows.map((r) => [r.text, says[r.id]])), all = rowsOf(parseLyrics(made.raw), 0);
            put(() => all); setSays(Object.fromEntries(all.map((r) => [r.id, old.get(r.text) ?? { sure: null }]))); setOn(null); setWay("lines");
            setNote(all.some((r) => r.time === null) ? "These have no times yet. Tap along to give them some, or leave it to Housetune." : "They are in the list. Nothing is saved yet.");
          }} /> : <ol ref={list} className="lines-list" data-way={way}>
            {holes.filter((h) => !timed.length || h.from < timed[0].time).map((h) => <Lacks key={`hole ${h.from}`} hole={h} sounds={sounds[h.text]} onPlay={playFrom} onAdd={(t) => add(null, t, h.from)} onSkip={() => setSkipped((s) => [...s, h.from])} />)}
            {rows.map((r, i) => {
              const open = on === r.id && way === "lines", bad = doubt(r), later = rows.slice(i + 1).find((o) => o.time !== null)?.time ?? Infinity;
              return [
                <li key={r.id} className="line" data-row={r.id} data-key={`row ${r.id}`} data-now={now === r.id} data-open={open} data-next={way === "tap" && next === r.id} data-doubt={bad}>
                  <button className="line-play" aria-label={r.time === null ? "No time yet" : `Play from ${sayTime(r.time)}`} title="Play from here" disabled={r.time === null} onClick={() => { setOn(r.id); playFrom(Math.max(0, r.time! - 0.6)); }}><Icon name={now === r.id && playing ? "loud" : "play"} size={16} /><span>{sayTime(r.time)}</span></button>
                  <div className="min-w-0">
                    <textarea className="line-text" rows={1} value={r.text} readOnly={way === "tap"} lang={is.language ?? undefined} spellCheck={false} maxLength={1000} placeholder="Nobody sings" aria-label={`Line ${i + 1}`}
                      onFocus={() => { if (way === "lines" || way === "tap") setOn(r.id); }} onChange={(e) => write(r, e.target.value)} onKeyDown={onKey(r, i)} />
                    {sounds[r.text] && <p className="line-sounds" lang="und-Latn">{sounds[r.text]}</p>}
                    {bad && <p className="line-heard"><span className="tag" data-is="waiting">Check</span> <span>Sounded like: {says[r.id].heard}<Sounds of={sounds[says[r.id].heard ?? ""]} /></span> <button className="quiet" onClick={() => right(r.id)}>It is right</button></p>}
                    {open && <div className="line-tools">
                      <div className="line-move" role="group" aria-label="Move it">
                        {STEPS.map(([by, name]) => <button key={name} className="switch" disabled={r.time === null} aria-label={`${Math.abs(by)} seconds ${by < 0 ? "earlier" : "later"}`} onClick={() => put((all) => move(all, r.id, by, reach))}>{name}</button>)}
                        <button className="switch strong" disabled={!here} title={here ? "It starts where the song is now" : "Play the song first"} onClick={() => put((all) => (reach === "one" && r.time !== null ? move(all, r.id, heard() - LATE - r.time, "one") : tap(all, r.id, heard() - LATE)))}>Starts now</button>
                        <TimeBox key={r.time} time={r.time} onTime={(t) => put((all) => (r.time === null ? tap(all, r.id, t) : move(all, r.id, t - r.time, reach)))} />
                      </div>
                      <div className="segments" role="radiogroup" aria-label="What is moved">{REACH.map(([to, name]) => <label key={to}><input type="radio" name="reach" checked={reach === to} onChange={() => setReach(to)} /><span>{name}</span></label>)}</div>
                      <div className="line-more"><button className="quiet" onClick={() => add(r.id)}>Add a line under it</button><button className="quiet" onClick={() => { put((all) => without(all, r.id)); setOn(null); }}>Take it out</button></div>
                    </div>}
                  </div>
                </li>,
                ...holes.filter((h) => r.time !== null && h.from >= r.time && h.from < later).map((h) => <Lacks key={`hole ${h.from}`} hole={h} sounds={sounds[h.text]} onPlay={playFrom} onAdd={(t) => add(r.id, t, h.from)} onSkip={() => setSkipped((s) => [...s, h.from])} />),
              ];
            })}
            {!rows.length && <li><button className="switch" onClick={() => add(null, "", here ? heard() : null)}>Add the first line</button></li>}
          </ol>}
        </>}
      </div>
      {is && rows && !picking && <div className="lines-bar" data-tap={way === "tap"}>
        {way === "tap" && <button className="tap" disabled={next === null} onPointerDown={(e: PointerEvent) => { if (here && playing) { e.preventDefault(); start(); } }} onClick={(e) => { if (!playing) playFrom(here ? heard() : Math.max(0, (rows.find((r) => r.id === next)?.time ?? 3) - 3)); else if (!e.detail) start(); }}>
          <b>{playing ? "Now" : "Play and tap along"}</b><span>{playing ? rows.find((r) => r.id === next)?.text : "Press when each line begins, with this button or Enter"}</span></button>}
        <p className="lines-says" role="status">{note ?? (changed ? ADMIN ? "Not saved yet." : "Not sent yet." : "")}</p>
        {!ADMIN && telling && <div className="lines-tell"><Report song={id} at={here ? heard() : lineOf(on)?.time ?? null} onDone={(text) => { setTelling(false); setNote(text); }} /></div>}
        {!ADMIN && !changed && <button className="quiet" aria-expanded={telling} onClick={() => setTelling((t) => !t)}>{telling ? "Never mind" : "Only say what is wrong"}</button>}
        {ADMIN && is.source === "own" && !changed && <button className="quiet" disabled={busy} onClick={() => void save("DELETE")}>{sureBack ? "Press again: yours are gone then" : "Go back to the found ones"}</button>}
        {(ADMIN || changed) && <button className="switch" disabled={!changed || busy} onClick={undo}>Undo</button>}
        <button className="switch strong" disabled={!changed || busy || !words} onClick={() => void (ADMIN ? save("PUT") : suggest())}>{ADMIN ? "Save" : "Send"}</button>
      </div>}
    </section>
  );
}

/** Somebody sings there and no line stands: what one listener thought it was can be taken as it is, or put right. */
const Lacks = ({ hole, sounds, onPlay, onAdd, onSkip }: { hole: Hole; sounds?: string; onPlay: (at: number) => void; onAdd: (text: string) => void; onSkip: () => void }) => (
  <li className="line lacks" data-key={`hole ${hole.from}`}>
    <button className="line-play" aria-label={`Play from ${sayTime(hole.from)}`} title="Play from here" onClick={() => onPlay(Math.max(0, hole.from - 0.6))}><Icon name="play" size={16} /><span>{sayTime(hole.from)}</span></button>
    <div className="min-w-0"><p>{hole.text ? <>No line here. It sounded like: <b>{hole.text}</b><Sounds of={sounds} /></> : "Someone sings here, and no line is written."}</p>
      <div className="line-more"><button className="switch" onClick={() => onAdd(hole.text)}>{hole.text ? "Add this line" : "Add a line"}</button><button className="quiet" onClick={onSkip}>Leave it</button></div></div>
  </li>
);

/** Words in Latin letters, under the ones they are of. */
const Sounds = ({ of }: { of?: string }) => (of ? <span className="block soft" lang="und-Latn">{of}</span> : null);

/** A line's time, to type. */
function TimeBox({ time, onTime }: { time: number | null; onTime: (to: number) => void }) {
  const [typed, setTyped] = useState(time === null ? "" : sayTime(time)), to = timeOf(typed), take = () => { if (to !== null && to !== time) onTime(to); };
  return <input className="line-at" inputMode="decimal" value={typed} placeholder="1:23.45" aria-label="Its time" aria-invalid={!!typed && to === null} onChange={(e) => setTyped(e.target.value)} onBlur={take} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); take(); } }} />;
}

/** All of it as one text, to paste or to put right in one go. */
function AsText({ rows, onUse }: { rows: Row[]; onUse: (text: string) => void }) {
  const was = useMemo(() => rows.map((r) => r.text).join("\n"), [rows]), [text, setText] = useState(was);
  return <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); onUse(text); }}>
    <textarea className="field lines-text" value={text} maxLength={MOST_LETTERS * 2} spellCheck={false} placeholder="Paste the words here, one line for each line that is sung" aria-label="All lines" onChange={(e) => setText(e.target.value)} />
    <p className="soft text-sm">Lines you leave alone keep their time. Lyrics with times, like [01:23.45], can be pasted too.</p>
    <button className="switch strong justify-self-start" disabled={!text.trim() || text === was}>Use this text</button>
  </form>;
}
