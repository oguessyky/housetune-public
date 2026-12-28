"use client";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { focusOf, pauses } from "../lib/keys.ts";
import { languageFor, languageOf, type Language } from "../lib/caption.ts";
import { creditsOf } from "../lib/credits.ts";
import { artistPage, isNow, pageOf } from "../lib/pages.ts";
import { paletteOf } from "../lib/palette.ts";
import type { Song } from "../lib/songs.ts";
import { OCEAN, apart, litOf, restingOf, saidOf, songHues, themeOf, timesOf, toneOf, type Hues, type Said, type ThemeName, type Tone, type ToneName } from "../lib/theme.ts";
import { FINGERS } from "../lib/touch.ts";
import { backgroundOf, styleOf, type Background, type Style } from "../lib/settings.ts";
import { ADMIN } from "../lib/side.ts";
import { Artists, OneArtist } from "./Artists.tsx";
import { Aside } from "./Aside.tsx";
import { Backdrop } from "./Backdrop.tsx";
import { Icon } from "./Icon.tsx";
import { Karaoke } from "./Karaoke.tsx";
import { ask, calm, ownLink, save, saved } from "./kept.ts";
import { FirstTheme } from "./FirstTheme.tsx";
import { Lines } from "./Lines.tsx";
import { Music } from "./Music.tsx";
import { OnePlaylist, Playlists } from "./Playlists.tsx";
import { PartyMenu, PartyScreen } from "./PartyScreen.tsx";
import { Burger, MorePlaces } from "./Places.tsx";
import type { Place } from "./Popup.tsx";
import { RestingWords } from "./Resting.tsx";
import { Seek } from "./Seek.tsx";
import { Settings } from "./Settings.tsx";
import { Share } from "./Share.tsx";
import { SongMenu } from "./SongMenu.tsx";
import { Cover, Go } from "./Songs.tsx";
import { Timing } from "./Timing.tsx";
import { UpNext } from "./UpNext.tsx";
import { useParty } from "./useParty.ts";
import { usePlayer, type Repeat } from "./usePlayer.ts";
import { useLyrics, useParts, useStudy, useRhythm } from "./useSong.ts";
import { useSwipe, useWheel } from "./useTouch.ts";

const REPEAT_SAYS: Record<Repeat, string> = { off: "Repeat is off", all: "Repeating the whole list", one: "Repeating this song" };
const PLACES = [["/", "now", "Now playing"], ["/music", "note", "Music"], ["/playlists", "list", "Playlists"], ["/artists", "person", "Artists"], ...(ADMIN ? [["/import", "plus", "Import"], ["/people", "people", "People"], ["/reports", "flag", "Reports"]] as const : [["/ask", "plus", "Ask"]] as const), ["/settings", "settings", "Settings"]] as const;
const OFTEN = 3;         // how many of them stand under a phone's player; the others are in its menu
const WIDE = 0.08;       // below this both sides of a song are the same, and taking the singer out would take everything

/** The hues of a song inside the chosen colour profile, led by its cover when it has one. */
async function huesOf(song: Song, tone: Tone): Promise<Hues> {
  const name = `${song.artist} ${song.album || song.title}`;
  if (!song.cover) return songHues(null, name, tone);
  try {
    const picture = new Image();
    picture.src = `/api/songs/${song.id}/cover`;
    await picture.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 48;
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    context.drawImage(picture, 0, 0, 48, 48);
    return songHues(paletteOf(context.getImageData(0, 0, 48, 48).data), name, tone);
  } catch {
    return songHues(null, name, tone);
  }
}

/** What only one of the two sides has. It is given to the page and not named here, so the other side is not sent it. */
type Only = { useAdding?: (changed: () => void) => ReturnType<typeof import("./useAdding.ts").useAdding> | null; Import?: typeof import("./Import.tsx").Import; People?: typeof import("./People.tsx").People; Reports?: typeof import("./Reports.tsx").Reports; ReportPage?: typeof import("./ReportPage.tsx").ReportPage; Requests?: typeof import("./Requests.tsx").Requests; Ask?: typeof import("./Ask.tsx").Ask; LyricsPage?: typeof import("./LyricsPage.tsx").LyricsPage; /** what stands in the settings for whoever uses this side */ Own: () => ReactNode };
const nothingAdded = () => null;
/** How much waits for an answer, by the page it is on. */
export type Waiting = Record<string, number>;

export function House({ only: { Import, People, Reports, ReportPage, Requests, Ask, LyricsPage, Own, useAdding = nothingAdded }, waiting: waits }: { only: Only; waiting: Waiting }) {
  const waiting = Object.values(waits).reduce((n, k) => n + k, 0);
  const player = usePlayer(), { song, playing, audio, heard, analyser, seek, move, toggle, mute, setWay, volume, repeat, showing: showFilm, noFilm, refresh } = player;
  const path = usePathname(), page = pageOf(path) ?? { name: "now" as const }, here = page.name === "now" || page.name === "shared";
  const [version, setVersion] = useState(0);
  const changed = useCallback(() => setVersion((v) => v + 1), []);
  const [written, setWritten] = useState(0), wrote = useCallback(() => setWritten((n) => n + 1), []);      // how often lyrics were written by hand here
  const adding = useAdding(changed);      // one or the other for good, so the order of hooks stays
  const [language, setLanguage] = useState<Language | null>(null), [look, setLook] = useState<Style>("glow");
  const lyrics = useLyrics(song?.id ?? null, look === "caption" ? language?.id ?? null : null, written), rhythm = useRhythm(song?.id ?? null), parts = useParts(song?.id ?? null);
  const [background, setBackground] = useState<Background>("still");
  const [canFlow, setCanFlow] = useState(true);
  const [hues, setHues] = useState<Hues>(restingOf(OCEAN)), [chosen, setTone] = useState<Tone | null>(null), tone = chosen ?? OCEAN;      // until it is read, the page has the hue app/layout.tsx gave it
  const [said, setSaid] = useState<Said>("device"), [night, setNight] = useState(true), lit = litOf(said, night);       // what was chosen, or what the device is; neon is dark in both
  const [asks, setAsks] = useState(false);       // no theme was chosen in this browser yet (D176)
  const [words, setWords] = useState(true);
  const [karaoke, setKaraoke] = useState(false);
  const [sung, setSung] = useState(0.2);                            // how much of the singer karaoke leaves in
  const [full, setFull] = useState(false);
  const [idle, setIdle] = useState(false), unseen = useRef(false);      // whether the singer's slider was away when it was pressed
  const [menu, setMenu] = useState<{ is: "song" | "share" | "timing"; song: Song; at: Place; out?: () => void } | null>(null);
  const [next, setNext] = useState(false), party = useParty(player), [partyAt, setPartyAt] = useState<Place | null>(null), [placesAt, setPlacesAt] = useState<Place | null>(null);
  const house = useRef<HTMLElement>(null), cover = useRef<HTMLImageElement>(null), finder = useRef<HTMLInputElement>(null);

  // ---- pages: only the address and what is seen change, so the song plays on
  const own = useRef<{ song: string; path: string } | null>(null);      // the short link of the song that plays
  const go = useCallback((to: string) => { if (to === "/" ? !isNow(location.pathname) : location.pathname !== to) history.pushState(null, "", to === "/" ? own.current?.path ?? "/" : to); }, []);
  useEffect(() => {      // Now playing has it as its address, so that can be copied to share the song
    if (!song || !here) return;
    let still = true;
    const show = () => { if (still && own.current && isNow(location.pathname) && location.pathname !== own.current.path) history.replaceState(null, "", own.current.path); };
    if (own.current?.song === song.id) { show(); return () => { still = false; }; }
    void ask<{ code: string }>("/api/share", { method: "POST", body: JSON.stringify({ song: song.id, at: 0 }) }).then((made) => {
      if (!still) return;
      own.current = made && { song: song.id, path: `/s/${made.code}` };
      if (made) { ownLink(made.code); show(); } else if (isNow(location.pathname)) history.replaceState(null, "", "/");      // not another song's
    });
    return () => { still = false; };
  }, [song, here, path]);
  const forget = player.forget, removed = useCallback((id: string) => {      // a song that was taken out: its address goes with it
    if (own.current?.song === id) { own.current = null; if (isNow(location.pathname)) history.replaceState(null, "", "/"); }
    forget(id); changed();
  }, [forget, changed]);
  const left = useRef("/music");                                    // the page that was open before Now playing
  useEffect(() => { if (!here) left.current = path; }, [here, path]);
  const flipNow = useCallback(() => { if (!full) go(here ? left.current : "/"); }, [full, go, here]);      // the full screen shows no page to go back to (D156)
  useEffect(() => { if (version) void refresh(); }, [version, refresh]);

  useEffect(() => {
    if (!song) { setHues(restingOf(tone)); return; }
    let still = true;
    void huesOf(song, tone).then((h) => { if (still) setHues((before) => apart(h, before[0], tone)); });
    return () => { still = false; };
  }, [song, tone]);
  useEffect(() => { if (song) document.title = song.artist ? `${song.title} by ${song.artist}` : song.title; }, [song, path]);      // going back brings an old title with it

  const shared = !!rhythm && rhythm.width >= WIDE, canPart = parts === "here" || shared;
  useEffect(() => { setWay({ karaoke, sung, shared, parts: parts === "here" ? song!.id : null }); }, [karaoke, sung, shared, parts, song, setWay]);

  const sing = player.setKaraoke;
  useEffect(() => { sing(karaoke); }, [karaoke, sing]);

  const leaveFull = useCallback(() => { if (document.fullscreenElement) void document.exitFullscreen(); setFull(false); }, []), wasHere = useRef(false);
  useEffect(() => {      // a link to another page leaves the full screen, which would hide that page
    if (full && !here && wasHere.current) leaveFull();
    wasHere.current = full && here;
  }, [full, here, leaveFull]);
  const toggleFull = useCallback(() => {
    if (full) { leaveFull(); return; }
    setFull(true); go("/");
    house.current?.requestFullscreen?.().catch(() => { /* it still fills the window */ });
  }, [full, go, leaveFull]);
  useEffect(() => {
    const left = () => { if (!document.fullscreenElement) setFull(false); };
    document.addEventListener("fullscreenchange", left);
    return () => document.removeEventListener("fullscreenchange", left);
  }, []);

  useEffect(() => {      // the controls step back while the song plays and nobody touches anything
    if (!playing) { setIdle(false); return; }
    let rest = setTimeout(() => setIdle(true), 3000);
    const stir = () => { setIdle(false); clearTimeout(rest); rest = setTimeout(() => setIdle(true), 3000); };
    const events = ["pointermove", "pointerdown", "keydown", "focusin", "wheel"];
    for (const name of events) addEventListener(name, stir, { passive: true });
    return () => { clearTimeout(rest); for (const name of events) removeEventListener(name, stir); };
  }, [playing]);

  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      const on = e.target as HTMLElement;
      const focus = focusOf(on), slider = focus.type === "range";
      if (e.ctrlKey || e.metaKey || e.altKey || on.closest("[popover]") || (["INPUT", "TEXTAREA", "SELECT"].includes(focus.tag) && !slider)) return;
      if (e.key === " " && pauses(focus)) { e.preventDefault(); if (!e.repeat) void toggle(); }
      if (e.defaultPrevented || (slider && e.key.startsWith("Arrow"))) return;
      if (e.repeat && !e.key.startsWith("Arrow")) return;
      const key = e.key.toLowerCase();
      if (key === "f") toggleFull();
      if (key === "m") mute();
      if (key === "k") void toggle();
      if (key === "j") seek(audio.current!.currentTime - 10);
      if (key === "l") seek(audio.current!.currentTime + 10);
      if (key === "q") setNext((on) => !on);
      if (key === "n") void move(1);
      if (key === "p") void move(-1);
      if (key === "/") { e.preventDefault(); go("/music"); setTimeout(() => finder.current?.focus(), 60); }
      if (e.key === "ArrowRight") { e.preventDefault(); seek(audio.current!.currentTime + 5); }
      if (e.key === "ArrowLeft") { e.preventDefault(); seek(audio.current!.currentTime - 5); }
    };
    // some browsers press a button when space is let go, not when it goes down
    const release = (e: KeyboardEvent) => { if (e.key === " " && !(e.target as HTMLElement).closest("[popover]") && pauses(focusOf(e.target as HTMLElement))) e.preventDefault(); };
    addEventListener("keydown", press); addEventListener("keyup", release);
    return () => { removeEventListener("keydown", press); removeEventListener("keyup", release); };
  }, [toggle, seek, move, mute, toggleFull, go, audio]);

  // ---- what this person chose last time
  useEffect(() => {
    setBackground(backgroundOf(saved("background"), saved("effect"))); setLook(styleOf(saved("style"))); setTone(toneOf(saved("tone"))); setLanguage(saved("translate") === null ? languageFor(navigator.language) : languageOf(saved("translate"))); setHues(restingOf(toneOf(saved("tone"))));
    setWords(saved("lyrics") !== "off"); setKaraoke(saved("karaoke") === "on");
    const singer = Number(saved("singer") ?? 0.2);
    if (singer >= 0 && singer <= 1) setSung(singer);
    setSaid(saidOf(saved("theme"), saved("tone")));
    if (saved("tone") === null) { save("theme", "device"); setAsks(saved("theme") === "device"); }      // a browser that keeps nothing is not asked each time
  }, []);
  /** The whole page melts from one look into the other. */
  const melt = useCallback((turn: () => void) => { if (document.startViewTransition && !calm()) document.startViewTransition(() => flushSync(turn)); else turn(); }, []);
  useEffect(() => { const dark = matchMedia("(prefers-color-scheme: dark)"), turn = () => melt(() => setNight(dark.matches)); setNight(dark.matches); dark.addEventListener("change", turn); return () => dark.removeEventListener("change", turn); }, [melt]);
  useLayoutEffect(() => { if (chosen) Object.assign(document.documentElement.dataset, { tone: chosen.id, theme: themeOf(lit, chosen) }); }, [chosen, lit]);
  const choose = useCallback((to: Said) => { save("theme", to); save("tone", tone.id); melt(() => setSaid(to)); }, [melt, tone]);
  const chooseTone = useCallback((to: ToneName) => { save("tone", to); melt(() => setTone(toneOf(to))); }, [melt]);
  const noFlow = useCallback(() => setCanFlow(false), []);
  const open = useCallback((song: Song, at: Place, out?: () => void) => setMenu({ is: "song", song, at, out }), []);
  const setSinger = useCallback((to: number) => { setSung(to); save("singer", String(to)); }, []);
  const overVolume = useWheel(volume, player.change), overSinger = useWheel(sung, setSinger);
  const onBar = useSwipe((way) => { if (way === "left") void move(1); else if (way === "right") void move(-1); else if ((way === "up") !== here) flipNow(); });
  const [pressed, setPressed] = useState<{ n: number; plays: boolean } | null>(null);
  const onStage = useSwipe((way) => { if (way === "left") void move(1); if (way === "right") void move(-1); });

  const style = useMemo(() => (chosen ? { "--hue": hues[0].toFixed(1), "--hue2": hues[2].toFixed(1) } : {}) as CSSProperties, [hues, chosen]);
  const behind = background === "fluid" && !canFlow ? "still" : background, flowing = behind === "fluid" && !showFilm;
  const picture = showFilm || (behind === "cover" && !!song?.cover), source = useCallback(() => (showFilm ? audio.current : cover.current), [showFilm, audio]);
  const flip = (key: string, on: boolean, set: (to: boolean) => void) => () => { set(!on); save(key, on ? "off" : "on"); };
  const lines = lyrics?.lines ?? null, says = lyrics?.note ?? (karaoke && lyrics && !lines ? "These lyrics have no times, so karaoke cannot follow them. Here they are to read." : null);
  const reads = !!song && (words || karaoke) && !!(lines || lyrics?.plain), scene = look === "scene" && !!lines && !karaoke, low = look === "caption" && !!lines && !karaoke, column = !karaoke && (look !== "flow" || !lines) && !scene && !low;
  const study = useStudy(song?.id ?? null, scene && showFilm && here);
  /** Nothing to read, and no video or fluid to see: on a phone the cover is the picture then (D100). With a subtitle there is room for both. */
  const bare = here && !next && !!song && !showFilm && behind === "cover" && (low ? reads : words || karaoke ? !!lyrics && !reads : true);
  /** With a mouse the picture is a large play button; what stands on it has its own use. On a phone only the button at the bottom is one (D102). */
  const onPress = (e: React.MouseEvent) => { if (!song || matchMedia(FINGERS).matches || (e.target as HTMLElement).closest("button, a, input, label, .tools, .note, .aside")) return;
    setPressed((p) => ({ n: (p?.n ?? 0) + 1, plays: !playing })); void toggle(); };
  const theme = themeOf(lit, tone), other: ThemeName = theme === "dark" ? "light" : "dark", times = timesOf(tone);
  const isAt = (to: string) => (to === "/" ? here : path === to || path.startsWith(`${to}/`));
  return (
    <main ref={house} className="house" style={style} data-full={full} data-idle={idle} data-playing={playing} data-next={next} data-here={here} data-bare={bare} data-party={!!party.party}>
      <nav className="nav" aria-label="Pages">
        <p className="brand">Housetune</p>
        {PLACES.map(([to, icon, name], i) => (
          <Go key={to} to={to} go={go} className={`place${i < OFTEN ? "" : " rare"}`} aria-current={isAt(to) ? "page" : undefined}><Icon name={icon} size={20} /><span>{name}</span>{waits[to] > 0 && <b className="badge" aria-label={`${waits[to]} waiting for an answer`}>{waits[to]}</b>}</Go>
        ))}
        {adding?.status && page.name !== "import" && <p role="status" className="going">{adding.status}</p>}
        {!tone.only && <button className="place theme" aria-label={`Change to ${times[other].toLowerCase()}`} title={`Change to ${times[other].toLowerCase()}`} onClick={() => choose(other)}><Icon name={other} size={20} /><span>{times[other]}</span></button>}
        <button className="place rest-of" aria-haspopup="dialog" aria-expanded={!!placesAt} aria-current={PLACES.slice(OFTEN).some(([to]) => isAt(to)) ? "page" : undefined} onClick={(e) => setPlacesAt(e.currentTarget)}>
          <Burger tone={tone} /><span>Menu</span>{waiting > 0 && <b className="badge" aria-label={`${waiting} waiting for an answer`}>{waiting}</b>}</button>
      </nav>

      <Music on={page.name === "music"} player={player} version={version} finder={finder} go={go} onMenu={open} onChanged={changed} onRemoved={removed} />
      {page.name === "playlists" && <Playlists go={go} version={version} />}
      {page.name === "playlist" && <OnePlaylist key={page.id} id={page.id} player={player} go={go} onChanged={changed} onMenu={open} version={version} />}
      {page.name === "artists" && <Artists go={go} version={version} />}
      {page.name === "artist" && <OneArtist key={page.artist} name={page.artist} player={player} go={go} onMenu={open} version={version} />}
      {page.name === "settings" && <Settings own={<Own />} language={language} onLanguage={(to) => { setLanguage(languageOf(to)); save("translate", to); }} look={look} onLook={(to) => { setLook(to); save("style", to); }} background={background} onBackground={(to) => { setBackground(to); save("background", to); }}
        canFlow={canFlow} noFlow={noFlow} theme={theme} said={said} onTheme={choose} tone={tone} onTone={chooseTone} hues={hues} song={song} onward={player.onward} onOnward={player.goOnward} />}
      {Import && adding && page.name === "import" && <Import adding={adding} player={player} version={version} onMenu={open} onRemoved={removed} onSongs={() => { changed(); void adding.watch(); }} />}
      {People && page.name === "people" && <People onSongs={changed} go={go} />}
      {Requests && page.name === "requests" && <Requests player={player} go={go} />}
      {Reports && page.name === "reports" && <Reports go={go} />}
      {ReportPage && page.name === "report" && <ReportPage key={page.id} id={page.id} player={player} go={go} onWritten={wrote} />}
      {LyricsPage && page.name === "lyrics" && <LyricsPage key={page.id} id={page.id} player={player} go={go} onWritten={wrote} />}
      {Ask && page.name === "ask" && <Ask player={player} />}

      {/* always here and never moved, so the song plays on: with a video it is also what is seen behind the words */}
      <div className="screen" data-on={here && showFilm} data-ready={player.ready} aria-hidden="true">
        <video key={player.body} ref={audio} className="film" preload="metadata" playsInline disablePictureInPicture tabIndex={-1} {...player.handlers} />
      </div>
      {here && <section className="stage" aria-label="Now playing" onClick={onPress} {...onStage} data-low={low} data-film={picture} data-ready={!showFilm || player.ready}>
        {!showFilm && <Backdrop background={behind} song={song} sleeve={!reads || column || low} picture={cover} hues={hues} theme={theme} tone={tone} playing={playing} analyser={analyser} rhythm={rhythm} heard={heard} onUnsupported={noFlow} />}
        {reads && !scene && <div className={picture ? "veil" : flowing ? "shade" : ""} data-wide={!column && !low} />}
        {!song && !party.party && (
          <div className="absolute inset-0 grid content-end p-[clamp(1.5rem,5vw,5rem)] pb-[calc(clamp(1.5rem,5vw,5rem)+var(--ground,0rem))]">
            <p className="lyric" style={{ margin: 0, textAlign: "left", color: "inherit" }}>Pick a song and the room takes its colour.</p>
            <p><Go to="/music" go={go} className="switch strong inline-block mt-4">{ADMIN ? "Open your music" : "Open the music"}</Go></p>
          </div>
        )}
        {reads && column && <div className="frame" />}
        {song && (words || karaoke) && !lyrics && <RestingWords key={`rest ${song.id}`} />}
        {song && lyrics && (karaoke && lines ? <Karaoke key={song.id} lines={lines} heard={heard} />
          : reads && <Lines key={`${song.id} ${look}`} look={look} lines={lines} plain={lyrics.plain} heard={heard} onSeek={seek} source={source} study={study} translate={!!language} />)}
        {pressed && <span key={pressed.n} className="pressed" aria-hidden="true"><Icon name={pressed.plays ? "play" : "pause"} size={34} /></span>}
        {song && (words || karaoke) && says && <Aside key={`${song.id} ${says}`} says={says} over={reads} song={song.id} go={go} />}
        {song && karaoke && lines && (
          <label className="singer" ref={overSinger} onPointerDown={() => { unseen.current = idle; }} onTouchEnd={(e) => { if (unseen.current) e.preventDefault(); }} title={parts === "here" ? undefined : canPart ? "The quick way for now, so some echo stays. A better one is being made" : undefined}>
            <span>Singer</span>
            {canPart ? <input className="slider" type="range" min={0} max={1} step={0.01} value={sung} style={{ "--at": sung } as CSSProperties}
              aria-label="How loud the singer is" onChange={(e) => setSinger(Number(e.target.value))} />
              : <span className="soft text-sm">{parts === "waiting" || !rhythm ? "Taking the singer out of this song" : "This recording cannot be parted from its singer"}</span>}
          </label>
        )}
        <PartyScreen here={party} queue={player.queue} />
        <div className="tools" role="group" aria-label="What is shown">
          <span className="which">
          {song && !karaoke && <button className="switch" aria-pressed={words} onClick={flip("lyrics", words, setWords)}>Lyrics</button>}
          {song && <button className="switch" aria-pressed={karaoke} onClick={flip("karaoke", karaoke, setKaraoke)}>Karaoke</button>}
          {song?.video && !karaoke && <button className="switch" aria-pressed={showFilm} disabled={noFilm === song.id}
            title={noFilm === song.id ? "This browser cannot play this video" : undefined} onClick={() => player.setFilm(!showFilm)}>Video</button>}
          {(karaoke || party.party) && <button className="switch" aria-pressed={!!party.party} onClick={(e) => setPartyAt(e.currentTarget)}>Party</button>}
          </span>
          {ADMIN && song && (words || karaoke) && lines && <button className="key timing" aria-label="Timing of the lyrics" title="Lyrics too early or too late?" onClick={(e) => setMenu({ is: "timing", song, at: e.currentTarget })}><Icon name="timing" size={20} /></button>}
          <button className="key" aria-label={full ? "Leave full screen" : "Full screen"} title={full ? "Leave full screen (F)" : "Full screen (F)"}
            onClick={toggleFull}><Icon name={full ? "smaller" : "larger"} size={20} /></button>
        </div>
      </section>}

      {next && <UpNext player={player} party={party} onClose={() => setNext(false)} onSaved={ADMIN ? changed : undefined} />}

      <section className="transport" aria-label="Player" {...onBar}
        onClick={(e) => { if (!(e.target as HTMLElement).closest("button, a, input, .seek")) flipNow(); }}>
        <Seek key={`seek ${song?.id}`} time={player.time} length={player.length} rhythm={rhythm} lines={lines} disabled={!song} onSeek={seek} />
        <div className="playing-now" key={song?.id ?? "none"}>
          {full ? <span className="art">{song && <Cover song={song} size={52} />}</span> : <Go to={here ? left.current : "/"} go={flipNow} className="art" aria-label={here ? "Back to where you were" : "Open now playing"} title={here ? "Back" : "Now playing"}>
            {song && <Cover song={song} size={52} />}
          </Go>}
          <div className="min-w-0">
            <p className="truncate font-semibold">{song?.title ?? "Nothing playing"}</p>
            {player.trouble ? <p role="alert" className="truncate text-sm" style={{ color: "var(--lamp)" }}>{player.trouble}</p>
              : song && <p className="by truncate text-sm soft">{song.artist ? creditsOf(song.artist).map((name, i) => <span key={name}>{i > 0 && ", "}<Go to={artistPage(name)} go={go} title={`More by ${name}`}>{name}</Go></span>) : "Unknown artist"}</p>}
          </div>
          {song && <button className="key" aria-label={`What to do with ${song.title}`} title="More" onClick={(e) => open(song, e.currentTarget)}><Icon name="menu" size={20} /></button>}
        </div>
        <div className="controls flex items-center gap-1">
          <button className="key mark" aria-label="Shuffle" aria-pressed={player.shuffle} title={player.shuffle ? "Shuffle is on" : "Shuffle is off"}
            onClick={() => void player.setShuffle(!player.shuffle)}><Icon name="shuffle" size={20} /></button>
          <button className="key" aria-label="Previous song" title="Previous song (P)" disabled={!song} onClick={() => void move(-1)}><Icon name="previous" /></button>
          <span className="play-at"><button className="key play" aria-label={playing ? "Pause" : "Play"} title={playing ? "Pause (Space)" : "Play (Space)"} onClick={() => void toggle()}><Icon name={playing ? "pause" : "play"} /></button>
            {/* a browser gives no sound after a refresh before the first press, wherever that is */}
            {player.blocked && song && <span className="go-on" role="status">Press to play on</span>}</span>
          <button className="key" aria-label="Next song" title={player.canNext ? "Next song (N)" : "Nothing follows"} disabled={!player.canNext} onClick={() => void move(1)}><Icon name="next" /></button>
          <button className="key mark" aria-label={`${REPEAT_SAYS[repeat]}. Change it`} aria-pressed={repeat !== "off"} title={REPEAT_SAYS[repeat]} onClick={player.nextRepeat}>
            <Icon name="repeat" size={20} />{repeat === "one" && <span className="one" aria-hidden="true">1</span>}
          </button>
        </div>
        <div className="more flex items-center gap-1 justify-end">
          <button className="key mark" aria-label="Up next" aria-pressed={next} title="Up next (Q)" onClick={() => setNext(!next)}><Icon name="queue" size={22} /></button>
        <div className="volume flex items-center gap-1" ref={overVolume}>
          <button className="key" aria-label={volume > 0 ? "Mute" : "Sound on"} title={volume > 0 ? "Mute (M)" : "Sound on (M)"} onClick={mute}>
            <Icon name={volume > 0 ? "loud" : "silent"} size={20} /></button>
          <input className="slider" style={{ "--at": volume, width: 110 } as CSSProperties} type="range" min={0} max={1} step={0.01}
            value={volume} aria-label="Volume" aria-valuetext={`${Math.round(volume * 100)} %`} title={`${Math.round(volume * 100)} %`} onChange={(e) => player.change(Number(e.target.value))} />
        </div>
        </div>
      </section>

      {asks && <FirstTheme tone={tone} theme={theme} onTone={chooseTone} onDone={() => { save("tone", tone.id); setAsks(false); }} />}
      {placesAt && <MorePlaces at={placesAt} onClose={() => setPlacesAt(null)}>
        {adding?.status && page.name !== "import" && <p role="status" className="px-3 pb-2 text-sm" style={{ color: "var(--lamp)" }}>{adding.status}</p>}
        {PLACES.slice(OFTEN).map(([to, icon, name]) => <Go key={to} to={to} go={go} className="choice" aria-current={isAt(to) ? "page" : undefined}><Icon name={icon} size={22} /><span>{name}</span>{waits[to] > 0 && <b className="badge">{waits[to]}</b>}</Go>)}
        {!tone.only && <button className="choice" onClick={() => choose(other)}><Icon name={other} size={22} /><span>{times[other]}</span></button>}
      </MorePlaces>}
      {partyAt && <PartyMenu here={party} at={partyAt} onClose={() => setPartyAt(null)} onStart={() => { setKaraoke(true); save("karaoke", "on"); if (!full) toggleFull(); }} />}
      {menu?.is === "song" && <SongMenu key={`menu ${menu.song.id}`} song={menu.song} player={player} go={go} at={menu.at} onOut={menu.out} onClose={() => setMenu(null)} onChanged={changed} onRemoved={removed} onShare={() => setMenu({ ...menu, is: "share" })}
        onTiming={ADMIN && menu.song.id === song?.id && lines ? () => setMenu({ ...menu, is: "timing" }) : undefined} />}
      {menu?.is === "share" && <Share key={`share ${menu.song.id}`} song={menu.song} time={menu.song.id === song?.id ? player.time : 0} at={menu.at} onClose={() => setMenu(null)} />}
      {ADMIN && menu?.is === "timing" && lyrics && <Timing shift={lyrics.shift} onShift={lyrics.setShift} at={menu.at} onClose={() => setMenu(null)} />}
    </main>
  );
}
