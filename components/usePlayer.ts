"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { placeOf, placeText } from "../lib/address.ts";
import { pageOf } from "../lib/pages.ts";
import { EMPTY, addLast, back, entries, follows, from, goesOn, jumpTo, moveTo, onward, opened, playNext, shuffled, takeOut, upNext, withWishes, type Queue, type Wish } from "../lib/queue.ts";
import { mixOf } from "../lib/company.ts";
import { makeSound, type Sound } from "../lib/sound.ts";
import { wantsFilm } from "../lib/settings.ts";
import { untilThere } from "../lib/recover.ts";
import { aheadIn, loaded, stillness } from "../lib/steady.ts";
import { woken } from "../lib/wake.ts";
import type { Song } from "../lib/songs.ts";
import { whichPlace, type KeptQueue as Kept, type Last } from "../lib/devices.ts";
import { ask, call, deviceHere, ownLink, save, saveHere, saved, savedHere } from "./kept.ts";

export type Repeat = "off" | "all" | "one";
export const REPEATS: Repeat[] = ["off", "all", "one"];
/** Where a song was picked from. `next` is the address the list goes on at, `playlist` is null for all music, and "artist:" with a name for an artist. */
export type List = { songs: Song[]; next: string | null; playlist: string | null; name?: string };

/** Songs whoever listens may like, one after the other (D58): for shuffle, and for when a list is over. */
const LIKED = "/api/songs/next", MOST_KEPT = 400, AHEAD = 20;
const order = () => (saved("sort") === "newest" ? "newest" : "artist");
const allAfter = (id: string) => `/api/songs?sort=${order()}&after=${id}`;

export function usePlayer() {
  // one player for both: a song's sound, or its video, which has the same sound in it
  const audio = useRef<HTMLVideoElement>(null), sound = useRef<Sound | null>(null), [body, setBody] = useState(0);      // `body`: which element plays, for a new one
  const [song, setSong] = useState<Song | null>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(0);
  const [volume, setVolume] = useState(1);
  // how the song is heard: with karaoke its singer is taken out, by its two parts where it has them
  const [way, setWay] = useState({ karaoke: false, sung: 1, parts: null as string | null, shared: false });
  const [shuffle, setShuffleShown] = useState(false);
  const [repeat, setRepeat] = useState<Repeat>("off");
  const [trouble, setTrouble] = useState<string | null>(null);
  const [onward_, setOnward] = useState(true), [blocked, setBlocked] = useState(false);      // whether music goes on after a list; whether the browser waits for a press
  const [queue, setQueue] = useState<Queue>(EMPTY), [awake, setAwake] = useState(false);      // whether what played last time is back
  const [film, setFilmShown] = useState(false);                         // whether videos are wanted
  const [showing, setShowing] = useState(false);                        // whether this song's is what plays
  const [ready, setReady] = useState(false);                            // and whether there is a picture of it yet
  const [noFilm, setNoFilm] = useState<string | null>(null);            // the song whose video did not play
  const q = useRef<Queue>(EMPTY), mixed = useRef(false), wants = useRef({ film: false, karaoke: false, not: null as string | null }), filling = useRef<{ at: string; job: Promise<void> } | null>(null);
  const now = useRef<{ song: string | null; told: number; from: number; film: boolean }>({ song: null, told: 0, from: 0, film: false }), levels = useRef({ loud: 1, way, together: false });

  // ---- the place in the song is kept in this browser only, never in the address
  const tell = useCallback(() => {
    const { song: id } = now.current, el = audio.current;
    if (!id || !el) return;
    const at = el.readyState ? el.currentTime : now.current.from;
    now.current.told = at;
    saveHere("place", placeText(id, at));
  }, []);

  // ---- and what is played here is told to Housetune, for this person's other devices (D163)
  const told = useRef({ at: 0, song: null as string | null, queue: "", played: false, seen: "" });
  const tellAll = useCallback((atOnce: boolean) => {
    const { song: id, told: at } = now.current, t = told.current;
    if (!id || !t.played || (!atOnce && t.song === id && Date.now() - t.at < 10_000)) return;
    const list = savedHere("queue") ?? "", changed = list !== t.queue;
    Object.assign(t, { at: Date.now(), song: id, queue: list });
    void call("/api/last", { method: "PUT", keepalive: true, body: JSON.stringify({ song: id, at, device: deviceHere(), ...(changed && list && { queue: JSON.parse(list) }) }) }).then((r) => { if (!r.ok) t.queue = ""; }, () => { t.queue = ""; });
  }, []);

  const put = useCallback((to: Queue) => {
    q.current = to; setQueue(to);
    const ids = (list: Queue["rest"]) => list.map((e) => e.song.id), { byHand, next, playlist, name } = to;
    saveHere("queue", JSON.stringify({ past: ids(to.past.slice(-20)), added: ids(to.added.filter((e) => !e.wish)).slice(0, MOST_KEPT), rest: ids(to.rest.slice(0, MOST_KEPT)), liked: to.rest.slice(0, MOST_KEPT).filter((e) => e.liked).length, byHand, next, playlist, name } satisfies Kept));
  }, []);

  const leaving = useRef(false);        // a page that is left stops its song, which is not someone pausing it
  const reload = useRef<(song: Song, at: number) => void>(() => {}), fault = useRef({ turn: 0, tried: null as number | null, again: null as number | null, straight: null as string | null, stuck: false, going: false });      // `going`: whether it is to play, which the player itself forgets with a fault
  /** `waits`: a video is loaded a little before it begins. `press`: the browser wants a press for the player itself. */
  const waits = useRef(false), press = useRef(false), still = useRef(stillness(5000)), clock = useRef(stillness(3000)), waking = useRef<ReturnType<typeof woken> | null>(null);
  /** Sees to it that sound can come out. An element is tied to its way to the speakers for good, so a new way needs a new element (D127). */
  const wake = useCallback(() => waking.current ??= (async () => {
    const make = () => sound.current = makeSound(audio.current!, levels.current.loud, mixOf({ ...levels.current.way, parts: false }));
    const before = !!sound.current, is = await woken((sound.current ?? make()).context, before);
    if (is !== "dead") return is;
    const old = audio.current!, at = old.readyState ? old.currentTime : now.current.from;
    leaving.current = true;                                             // nobody paused it
    sound.current!.end(); old.removeAttribute("src"); old.load();
    flushSync(() => setBody((n) => n + 1));
    if (q.current.now) reload.current(q.current.now.song, at);
    return woken(make().context, false);
  })().finally(() => { waking.current = null; }), []);
  const begin = useCallback(async () => {
    const el = audio.current!;                                          // by now it may be a new one
    const turn = fault.current.turn, wanted = () => fault.current.going && fault.current.turn === turn && !el.error;
    if (now.current.film && el.paused && !document.hidden) {
      // a browser begins with a few tenths of a second, and on a slow connection a video runs dry at once
      waits.current = true; setPlaying(true); el.preload = "auto";
      await loaded(el, 2, 8000, wanted);
      if (fault.current.turn === turn) waits.current = false;
      if (!wanted()) { if (fault.current.turn === turn) setPlaying(false); return; }
    }
    await el.play().catch((e: Error) => {
      if (e.name === "AbortError" || el.error) return;
      setPlaying(false);
      if (e.name === "NotAllowedError") { press.current = true; setBlocked(true); } else setTrouble("This song could not be started.");
    });
  }, []);
  const start = useCallback(async () => {
    const el = audio.current!;
    if (el.error && q.current.now) { setTrouble(null); reload.current(q.current.now.song, now.current.told); }      // a fault stays until the song is loaded again
    if (fault.current.stuck && q.current.now) { fault.current.straight = q.current.now.song.id; reload.current(q.current.now.song, el.readyState ? el.currentTime : now.current.from); }      // pressed again because nothing came
    fault.current.going = true; press.current = false;
    if (sound.current && el.paused) { waits.current = true; setPlaying(true); }      // it may take two seconds, and can be stopped
    // right after a reload a browser may give no sound before the first press, and does not say so
    const is = await wake();
    waits.current = false; setBlocked(is !== "on");
    if (is !== "on") { if (audio.current!.paused) setPlaying(false); return; }
    if (fault.current.going) await begin();                             // or it was stopped meanwhile
  }, [wake, begin]);

  const hold = useCallback(() => {
    if (waits.current ? !aheadIn(audio.current!) : still.current.stuck(Date.now())) fault.current.stuck = true;
    fault.current.going = false; waits.current = false; setPlaying(false); audio.current?.pause();
  }, []);

  const load = useCallback((chosen: Song, at: number) => {
    const el = audio.current!, asFilm = wantsFilm(wants.current) && chosen.video && wants.current.not !== chosen.id;
    now.current = { song: chosen.id, told: at, from: at, film: asFilm };
    setShowing(asFilm); setReady(false);
    // after a fault it is asked for without the helper that loads ahead (D120)
    el.src = `/api/songs/${chosen.id}/${asFilm ? "video" : "audio"}${fault.current.straight === chosen.id ? "?straight" : ""}`;
    if (at) el.currentTime = at;
    fault.current.turn++; fault.current.stuck = false; waits.current = false;
  }, []);
  useEffect(() => { reload.current = load; }, [load]);
  // ---- how much of a song was heard, for choosing the next ones
  const heardFor = useRef({ song: null as string | null, seconds: 0, at: 0 });
  const report = useCallback(() => {
    const { song: id, seconds } = heardFor.current;
    heardFor.current = { song: now.current.song, seconds: 0, at: now.current.from };
    saveHere("heard-for", "");
    if (id && seconds >= 2) void call("/api/plays", { method: "POST", keepalive: true, body: JSON.stringify({ song: id, heard: Math.round(seconds * 10) / 10 }) }).catch(() => { /* one less to learn from */ });
  }, []);
  const open = useCallback((chosen: Song, at = 0) => {
    if (heardFor.current.song) report();
    heardFor.current = { song: chosen.id, seconds: 0, at };
    setTrouble(null); setSong(chosen); setTime(at); setLength(chosen.duration ?? 0);
    load(chosen, at);
    tell();
  }, [load, tell, report]);
  const run = useCallback((to: Queue) => { put(to); open(to.now!.song); void start(); }, [put, open, start]);

  // ---- what comes next
  /** Brings in more of the list when what is left of it gets short. */
  const fill = useCallback((): Promise<void> => {
    const at = q.current.next;
    if (!at) return Promise.resolve();
    if (filling.current?.at === at) return filling.current.job;
    const job = (async () => {
      const ids = () => [...(q.current.now ? [q.current.now] : []), ...upNext(q.current)].map((e) => e.song.id);
      const chance = at === LIKED, not = chance ? [...ids(), ...q.current.past.slice(-60).map((e) => e.song.id)].slice(0, 200) : [];
      const page = await ask<{ songs: Song[]; next?: string | null }>(chance ? `${LIKED}?n=${AHEAD}&after=${(upNext(q.current).at(-1) ?? q.current.now)?.song.id ?? ""}&not=${not.join()}` : at);
      if (!page || q.current.next !== at) return;                     // another list was started meanwhile
      const there = new Set(chance ? ids() : []), songs = page.songs.filter((s) => !there.has(s.id));
      if (chance && !songs.length) { put({ ...q.current, next: null }); return; }      // there are no others
      put({ ...q.current, rest: [...q.current.rest, ...entries(songs, chance && !mixed.current)], next: chance ? LIKED : page.next ? at.replace(/after=[^&]*/, `after=${page.next}`) : null });
    })().finally(() => { filling.current = null; });
    filling.current = { at, job };
    return job;
  }, [put]);
  const over = useRef<number | null>(null);
  useEffect(() => {
    if (!queue.now) return;
    if (queue.next && queue.rest.length < 10) void fill();
    // the list is nearly over: songs like it follow, once, unless someone wants it to stop there
    else if (!queue.next && onward_ && repeat === "off" && queue.rest.length < 3 && over.current !== queue.now.key) { over.current = queue.now.key; put({ ...q.current, next: LIKED }); }
  }, [queue, fill, onward_, repeat, put]);
  const goOnward = useCallback((to: boolean) => {
    setOnward(to); save("onward", to ? "on" : "off"); over.current = null;
    if (!to) put({ ...q.current, rest: q.current.rest.filter((e) => !e.liked), next: q.current.next === LIKED && !mixed.current ? null : q.current.next });
  }, [put]);

  const play = useCallback((chosen: Song, list: List) => {
    const { songs, ...rest } = list, next = from(songs, chosen, rest, q.current);
    run(!mixed.current ? next : list.playlist ? shuffled(next, songs) : { ...next, rest: [], next: LIKED });
  }, [run]);

  /** Picked from a list: the one that is playing pauses instead of starting over. */
  const pick = useCallback((chosen: Song, list: List) => {
    const el = audio.current!;
    if (chosen.id !== now.current.song) play(chosen, list);
    else if (waits.current) hold();
    else if (el.paused || el.error) void start(); else hold();
  }, [play, start, hold]);

  /** Straight after this song, or after the others that were added. */
  const add = useCallback((chosen: Song, soon: boolean) => {
    if (!q.current.now) play(chosen, { songs: [chosen], next: null, playlist: null });
    else put(soon ? playNext(q.current, chosen) : addLast(q.current, chosen));
  }, [play, put]);
  const drop = useCallback((key: number) => put(takeOut(q.current, key)), [put]);
  const shift = useCallback((key: number, to: number) => put(moveTo(q.current, key, to)), [put]);
  const jump = useCallback((key: number) => { const to = jumpTo(q.current, key); if (to) run(to); }, [run]);
  /** A song that was taken out of the music (D114): it is not played again, and the next one follows when it was playing. */
  const forget = useCallback((id: string) => {
    const without = (to: Queue): Queue => ({ ...to, past: to.past.filter((e) => e.song.id !== id), added: to.added.filter((e) => e.song.id !== id), rest: to.rest.filter((e) => e.song.id !== id) });
    const left = without(q.current), here = left.now?.song.id === id, el = audio.current!, going = !el.paused || waits.current;
    if (!here) { put(left); return; }
    const next = onward(left), to = next && without(next);
    if (to?.now) { if (going) run(to); else { put(to); open(to.now.song); } return; }
    hold(); fault.current.turn++; now.current = { song: null, told: 0, from: 0, film: false };
    el.removeAttribute("src"); el.load();
    put(EMPTY); setSong(null); setTrouble(null); setTime(0); setLength(0); saveHere("place", "");
  }, [put, run, open, hold]);
  const clear = useCallback(() => put({ ...q.current, added: q.current.added.filter((e) => e.wish) }), [put]);
  /** What the guests of a party asked for (D87). When nothing plays, the first of it starts. */
  const wish = useCallback((wishes: Wish[], singing: Wish | null) => {
    const to = withWishes(q.current, wishes, singing);
    if (to !== q.current) put(to);
    if (to.added.some((e) => e.wish) && (!to.now || audio.current!.ended)) run(onward(to)!);
  }, [put, run]);

  const listOf = (id: string) => ask<{ name: string; songs: Song[] }>(id.startsWith("artist:") ? `/api/artists/${encodeURIComponent(id.slice(7))}` : `/api/playlists/${id}`);
  const setShuffle = useCallback(async (to: boolean, songs?: Song[]) => {
    mixed.current = to; setShuffleShown(to); save("shuffle", to ? "on" : "off");
    const { playlist: list, now: here } = q.current;
    if (!here || songs) return;                                       // a list is about to be started
    if (!list) { put({ ...q.current, rest: [], next: to ? LIKED : allAfter(here.song.id) }); return; }
    const all = await listOf(list);
    if (!all || q.current.playlist !== list || mixed.current !== to) return;
    if (to) { put(shuffled(q.current, all.songs)); return; }
    // on from this song, or from the last one that came from the list when this one was added
    const last = [q.current.now!, ...q.current.past.toReversed()].map((e) => all.songs.findIndex((s) => s.id === e.song.id)).find((i) => i >= 0) ?? -1;
    put({ ...q.current, rest: entries(all.songs.slice(last + 1)), next: null });
  }, [put]);

  /** A playlist was changed while it plays. */
  const requeue = useCallback((list: string, songs: Song[]) => {
    if (q.current.playlist !== list) return;
    const at = songs.findIndex((s) => s.id === q.current.now?.song.id), still = q.current.rest.filter((e) => songs.some((s) => s.id === e.song.id));
    put({ ...q.current, rest: at < 0 || mixed.current ? still : entries(songs.slice(at + 1)) });
  }, [put]);

  /** The song that was played last on another device, at its place there. It waits for Play. False: it is not to be had here. */
  const adopt = useRef<(theirs: Last) => Promise<boolean>>(async () => false);
  useEffect(() => { adopt.current = async ({ song: id, at, queue: kept }) => {
    const ids = [...new Set(kept ? [...kept.past, ...kept.added, ...kept.rest] : [])], turn = fault.current.turn;
    const [found, some] = await Promise.all([ask<Song>(`/api/songs/${id}`), ids.length ? ask<{ songs: Song[] }>("/api/songs/some", { method: "POST", body: JSON.stringify({ ids }) }) : null]);
    if (!found) return false;
    if (fault.current.turn !== turn || fault.current.going) return true;      // something was picked meanwhile
    const known = new Map(some?.songs.map((s) => [s.id, s])), list = (l: string[]) => entries(l.flatMap((one) => known.get(one) ?? []));
    put(kept && (some || !ids.length) ? { ...kept, past: list(kept.past), added: list(kept.added), rest: list(kept.rest).map((e, i, all) => (i >= all.length - (kept.liked ?? 0) ? { ...e, liked: true } : e)), now: entries([found])[0] }
      : from([found], found, { next: mixed.current ? LIKED : allAfter(found.id), playlist: null }, EMPTY));
    told.current.played = false; saveHere("playing", "off");
    open(found, Math.min(at, Math.max(0, (found.duration ?? Infinity) - 1)));
    return true;
  }; }, [put, open]);
  /** Somebody comes back to this page: they may have gone on with another device meanwhile. */
  const lookThere = useCallback(async () => {
    const theirs = (await ask<{ last: (Last & { seen: string }) | null }>("/api/last"))?.last;
    if (!theirs || theirs.device === deviceHere() || theirs.seen === told.current.seen || fault.current.going || waits.current || q.current.added.some((e) => e.wish)) return;
    told.current.seen = theirs.seen;
    if (theirs.song !== now.current.song || Math.abs(theirs.at - now.current.told) > 3) await adopt.current(theirs);
  }, []);

  useEffect(() => {      // a shared song, or the one from last time, waits where it was
    wants.current.film = saved("video") === "on"; mixed.current = saved("shuffle") === "on";
    setFilmShown(wants.current.film); setShuffleShown(mixed.current); setOnward(saved("onward") !== "off");
    void (async () => {
      const page = pageOf(location.pathname), device = deviceHere(), others = ask<{ last: (Last & { seen: string }) | null }>("/api/last");
      let link = placeOf(location.search), lost: string | null = null, mine = false;      // `mine`: the link this page gave itself, which nobody opened
      if (page?.name === "shared") {
        link = await ask<{ song: string; at: number }>(`/api/share/${page.code}`);
        if (!link) { lost = "This link leads nowhere any more."; history.replaceState(null, "", "/"); }
        mine = ownLink() === page.code;
        link = opened({ link, own: mine, last: placeOf(savedHere("place") ?? "") });
      } else if (location.search) history.replaceState(null, "", location.pathname);
      const last = placeOf(savedHere("place") ?? ""), theirs = (await others)?.last ?? null;
      told.current.seen = theirs?.seen ?? "";
      const from_ = whichPlace({ link: mine ? null : link, own: last, theirs, device }) === "theirs" ? theirs : null;
      if (from_ && await adopt.current(from_)) return;
      for (const place of [link, last]) {
        const found = place && await ask<Song>(`/api/songs/${place.song}`);
        if (!found) continue;
        let kept: Kept | null = null;
        try { kept = JSON.parse(savedHere("queue") ?? "null"); } catch { /* as if there was none */ }
        const ids = kept ? [...new Set([...kept.past, ...kept.added, ...kept.rest])] : [];
        const some = ids.length ? await ask<{ songs: Song[] }>("/api/songs/some", { method: "POST", body: JSON.stringify({ ids }) }) : null;
        if (audio.current?.src) return;                               // something was picked meanwhile
        const known = new Map(some?.songs.map((s) => [s.id, s])), list = (l: string[]) => entries(l.flatMap((id) => known.get(id) ?? []));
        const old: Queue | null = kept && some ? { ...kept, past: list(kept.past), added: list(kept.added), rest: list(kept.rest).map((e, i, all) => (i >= all.length - (kept.liked ?? 0) ? { ...e, liked: true } : e)), now: entries([found])[0] } : null;
        put(old && last?.song === found.id ? old
          : from([found], found, { next: mixed.current ? LIKED : allAfter(found.id), playlist: null }, old ? { ...old, now: null } : EMPTY));
        open(found, Math.min(place.at, Math.max(0, (found.duration ?? Infinity) - 1)));
        const [was, seconds] = (savedHere("heard-for") ?? "").split(" ");
        if (was === found.id && Number(seconds) > 0) heardFor.current.seconds = Number(seconds);
        if (goesOn({ playing: savedHere("playing"), link, last })) void start();
        break;
      }
      if (lost) setTrouble(lost);
    })().finally(() => setAwake(true));
  }, [open, put, start]);

  useEffect(() => {
    const hidden = () => {
      if (document.hidden) { tell(); tellAll(true); }
      else if (fault.current.going && sound.current && !audio.current?.paused) void start();      // back again: is there still sound?
      else if (awake) void lookThere();
    };
    const gone = () => { tell(); tellAll(true); };
    addEventListener("pagehide", gone); const going = () => { leaving.current = true; };
    addEventListener("pagehide", going); document.addEventListener("visibilitychange", hidden);
    return () => { removeEventListener("pagehide", gone); removeEventListener("pagehide", going); document.removeEventListener("visibilitychange", hidden); };
  }, [tell, tellAll, lookThere, awake, start]);

  useEffect(() => {      // the browser gives sound from the first press on: the song goes on with it
    if (!blocked) return;
    const go = () => { if (audio.current?.paused) void start(); };
    // where someone lets this site play by itself, the browser may only be late with it
    const context = sound.current?.context, late = () => { if (context?.state === "running" && !press.current) go(); };
    late();
    addEventListener("click", go); addEventListener("keyup", go); context?.addEventListener("statechange", late);
    return () => { removeEventListener("click", go); removeEventListener("keyup", go); context?.removeEventListener("statechange", late); };
  }, [blocked, start]);

  // ---- a minute of what plays is loaded ahead, and then the start of the next song (D120), by public/ahead.js
  const after = queue.added[0]?.song ?? queue.rest[0]?.song ?? null, following = after?.id ?? null, soon = playing && time > 20;
  useEffect(() => { void navigator.serviceWorker?.register("/ahead.js").catch(() => { /* the browser loads as it does by itself */ }); }, []);
  const second = Math.floor(time), saving = () => !!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
  useEffect(() => {
    const helper = navigator.serviceWorker?.controller, el = audio.current;
    if (!helper || !song || !el || now.current.song !== song.id) return;
    const at = (id: string, film: boolean, parts: boolean) => [film ? "video" : "audio", ...(parts ? ["band", "voice"] : [])].map((w) => `/api/songs/${id}/${w}`);
    const film = !!after?.video && wantsFilm(wants.current), all = el.duration || song.duration;
    helper.postMessage({
      now: fault.current.straight === song.id ? [] : at(song.id, now.current.film, way.karaoke && way.parts === song.id).map((url) => ({ url, at: el.currentTime, length: all })),
      next: after && soon ? at(after.id, film, way.karaoke).map((url) => ({ url, length: after.duration })) : [], spare: saving(), playing,
    });
  }, [second, song, showing, way, after, soon, playing]);
  useEffect(() => {      // where a browser has no such helper, the next song is fetched while this one plays
    if (!soon || !following || navigator.serviceWorker?.controller || (after?.video && wantsFilm(wants.current)) || saving()) return;
    const stop = new AbortController();
    void fetch(`/api/songs/${following}/audio`, { signal: stop.signal, priority: "low" }).then((r) => r.arrayBuffer()).catch(() => { /* it is fetched when its turn comes */ });
    return () => stop.abort();
  }, [soon, following, after?.video]);

  /** From the start of the list, or of all music. */
  const again = useCallback(async () => {
    const id = q.current.playlist, list = id ? await listOf(id) : await ask<{ songs: Song[]; next: string | null }>(`/api/songs?sort=${order()}`);
    if (!list?.songs.length) return;
    const first = list.songs[mixed.current ? Math.floor(Math.random() * list.songs.length) : 0];
    play(first, "name" in list ? { songs: list.songs, next: null, playlist: id, name: list.name } : { songs: list.songs, next: list.next && allAfter(list.next), playlist: null });
  }, [play]);

  const toggle = useCallback(async () => {
    const el = audio.current!;
    if (!el.src) await again(); else if (waits.current) hold(); else if (el.paused || el.error) void start(); else hold();
  }, [again, start, hold]);

  const seek = useCallback((to: number) => {
    const el = audio.current!;
    if (!el.src) return;
    el.currentTime = Math.max(0, Math.min(to, el.duration || to)); setTime(el.currentTime); tell();
  }, [tell]);

  const move = useCallback(async (by: 1 | -1) => {
    if (!q.current.now) return;
    if (by < 0) {
      const before = audio.current!.currentTime > 3 ? null : back(q.current);
      if (before) run(before); else if (audio.current!.error) { now.current.told = 0; void start(); } else seek(0);
      return;
    }
    if (!upNext(q.current).length) await fill();
    const to = onward(q.current);
    if (to) run(to);
    else if (repeat === "all") await again();
  }, [run, seek, start, fill, again, repeat]);

  // ---- the video in place of the sound: one is loaded, never both
  const swap = useCallback(() => {
    const el = audio.current!, here = q.current.now?.song;
    if (!here?.video || !el.src || now.current.film === (wantsFilm(wants.current) && wants.current.not !== here.id)) return;
    const going = !el.paused || waits.current;
    load(here, el.readyState ? el.currentTime : now.current.from);
    if (going) void start();
  }, [load, start]);
  const setFilm = useCallback((to: boolean) => {
    wants.current = { ...wants.current, film: to, not: null }; setNoFilm(null); save("video", to ? "on" : "off");
    setFilmShown(to);
    swap();
  }, [swap]);
  /** Karaoke always brings the video with it when the song has one (D133). */
  const setKaraoke = useCallback((to: boolean) => { if (wants.current.karaoke === to) return; wants.current.karaoke = to; swap(); }, [swap]);
  /** A song stopped with a fault. When Housetune does not answer it goes on once it does; else a video gives way to its sound, and a sound is tried once more. */
  const failed = useCallback(async () => {
    const here = q.current.now, turn = fault.current.turn;
    setPlaying(false);
    if (!here) { setTrouble("This song could not be played."); return; }
    const missed = await untilThere(async () => {
      const there = await call(`/api/songs/${here.song.id}`).then((r) => r.status < 500, () => false);
      if (!there && fault.current.turn === turn) setTrouble("Housetune does not answer just now. The song goes on by itself.");
      return there;
    }, () => fault.current.turn === turn);
    if (missed === null) return;                                      // something else was picked, or this one again
    const helped = !missed && !!navigator.serviceWorker?.controller && fault.current.straight !== here.song.id;
    if (helped && audio.current!.error?.code === 2 && fault.current.again !== here.key) fault.current.again = here.key;      // the browser may have put it to sleep
    else if (helped) fault.current.straight = here.song.id;
    else if (!missed && now.current.film) { wants.current.not = here.song.id; setNoFilm(here.song.id); }
    else if (!missed && fault.current.tried === here.key) { setTrouble("This song could not be played."); return; }
    else if (!missed) fault.current.tried = here.key;
    const going = fault.current.going;
    setTrouble(null); load(here.song, now.current.told);
    if (going) void start();
  }, [load, start]);

  useEffect(() => {      // a connection that died says nothing: the song is loaded again where it stands still
    const el = audio.current!, came = () => still.current.came(Date.now());
    el.addEventListener("progress", came);
    const look = setInterval(() => {
      const here = q.current.now, helped = !!navigator.serviceWorker?.controller && fault.current.straight !== here?.song.id;
      const going = !!here && fault.current.going && !el.paused && !el.ended && !el.error && sound.current?.context.state === "running";
      if (clock.current.look(sound.current?.context.currentTime ?? 0, going && !waking.current, Date.now())) { void start(); return; }
      if (!still.current.look(el.currentTime, going, Date.now(), helped ? 4000 : 0)) return;      // the helper asks again by itself first
      fault.current.straight = here!.song.id;
      load(here!.song, el.readyState ? el.currentTime : now.current.from); void start();
    }, 1000);
    return () => { clearInterval(look); el.removeEventListener("progress", came); };
  }, [body, load, start]);

  /** Looks again at what is known of this song: it may have got a video. */
  const refresh = useCallback(async () => {
    const here = q.current.now, fresh = here && await ask<Song>(`/api/songs/${here.song.id}`);
    if (!fresh || q.current.now?.key !== here.key || (fresh.video === here.song.video && fresh.title === here.song.title && fresh.artist === here.song.artist)) return;
    put({ ...q.current, now: { ...here, song: fresh } }); setSong(fresh);
  }, [put]);

  useEffect(() => {      // the keys on a keyboard or headphones
    const keys = navigator.mediaSession;
    if (!keys || !song) return;
    keys.metadata = new MediaMetadata({ title: song.title, artist: song.artist, album: song.album,
      artwork: song.cover ? [{ src: `/api/songs/${song.id}/cover` }] : [] });
    keys.setActionHandler("play", () => void start());
    keys.setActionHandler("pause", hold);
    keys.setActionHandler("nexttrack", () => void move(1));
    keys.setActionHandler("previoustrack", () => void move(-1));
  }, [song, start, move, hold]);

  // ---- loudness, and what this person chose last time
  const change = useCallback((to: number) => { setVolume(to); save("volume", String(to)); }, []);
  const before = useRef(1);
  const mute = useCallback(() => {
    if (volume > 0) before.current = volume;
    change(volume > 0 ? 0 : before.current);
  }, [volume, change]);
  useEffect(() => {
    const last = Number(saved("volume") ?? 1), again = saved("repeat") as Repeat;
    if (last >= 0 && last <= 1) setVolume(last);
    if (REPEATS.includes(again)) setRepeat(again);
  }, []);
  useEffect(() => { levels.current.loud = volume ** 2; sound.current?.loudness(volume ** 2); }, [volume]);
  const mix = useCallback(() => {
    const { way, together } = levels.current;
    sound.current?.mix(mixOf({ ...way, parts: together }));
  }, []);
  useEffect(() => { levels.current.way = way; mix(); }, [way, mix]);
  useEffect(() => {      // the parts are kept beside the song, and heard once both are there
    if (!way.karaoke || !way.parts) { sound.current?.company.bring(null); levels.current.together = false; mix(); return; }
    const look = () => {
      const s = sound.current;
      if (!s) return;
      s.company.bring(now.current.song === way.parts ? way.parts : null);
      const together = s.company.follow();
      if (together !== levels.current.together) { levels.current.together = together; mix(); }
    };
    look();
    const again = setInterval(look, 120);
    return () => clearInterval(again);
  }, [way, mix]);

  const handlers = useMemo(() => ({
    onPlay: () => { leaving.current = false; told.current.played = true; setPlaying(true); saveHere("playing", "on"); },
    onPause: () => { setPlaying(false); tell(); tellAll(true); if (!leaving.current) saveHere("playing", "off"); },
    onTimeUpdate: () => {
      const at = audio.current!.currentTime;
      setTime(at);
      const h = heardFor.current, passed = at - h.at;
      h.at = at;
      if (passed > 0 && passed < 2) h.seconds += passed;
      if (Math.abs(at - now.current.told) >= 1) { tell(); if (!audio.current!.paused) tellAll(false); if (h.song) saveHere("heard-for", `${h.song} ${h.seconds.toFixed(1)}`); }
    },
    onLoadedMetadata: () => { const el = audio.current!; if (now.current.from && Math.abs(el.currentTime - now.current.from) > 0.5 && el.paused) el.currentTime = now.current.from; },
    onLoadedData: () => setReady(true),
    onDurationChange: () => { const d = audio.current!.duration; if (Number.isFinite(d)) setLength(d); },
    onError: () => void failed(),
  }), [tell, tellAll, failed]);
  const ended = useCallback(() => { report(); if (repeat === "one") { seek(0); void start(); } else void move(1); }, [repeat, seek, start, move, report]);

  const analyser = useCallback(() => sound.current?.analyser ?? null, []);
  /** Where the song is as it reaches the ear, a little behind where the player is. */
  const heard = useCallback(() => Math.max(0, (audio.current?.currentTime ?? 0) - (sound.current?.context.outputLatency || 0)), []);

  return {
    audio, body, song, playing, time, length, volume, blocked, onward: onward_, goOnward, canNext: follows(queue, repeat), shuffle, repeat, trouble, queue, awake, film, showing, ready, noFilm, analyser, heard,
    play, pick, add, drop, shift, jump, forget, clear, wish, requeue, toggle, seek, move, change, mute, setWay, setShuffle, setFilm, setKaraoke, refresh, handlers: { ...handlers, onEnded: ended },
    nextRepeat: () => { const to = REPEATS[(REPEATS.indexOf(repeat) + 1) % 3]; setRepeat(to); save("repeat", to); },
    repeatAs: (to: Repeat) => { setRepeat(to); save("repeat", to); },
  };
}
export type Player = ReturnType<typeof usePlayer>;
