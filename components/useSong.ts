"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { parseLyrics, type Line } from "../lib/lrc.ts";
import { withBreaks, type Pause } from "../lib/breaks.ts";
import { unpack, type Rhythm } from "../lib/rhythm.ts";
import { unpack as unpackStudy, type Study } from "../lib/scene.ts";
import { call } from "./kept.ts";

export type Words = { lines: Line[] | null; plain: string | null; note: string | null; shift: number; setShift: (to: number) => void };
type Known = { song: string; lines: Line[] | null; pauses?: Pause[]; plain: string | null; note: string | null; shift: number };
const NOTE: Record<string, string> = {
  none: "No lyrics were found for this song.",
  unknown: "No lyrics yet. They could not be looked up just now.",
};

/** A song's lyrics; null until they are there. */
/** `to`: the language to look for a second line in. `written`: another number when someone wrote the words themselves, so they are asked for again. */
export function useLyrics(song: string | null, to: string | null, written = 0): Words | null {
  const [state, setState] = useState<Known | null>(null), [second, setSecond] = useState<{ of: string; lines: string[] } | null>(null), saving = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    if (!song) return;
    const stop = new AbortController(), set = (words: Partial<Known>) => setState({ song, lines: null, plain: null, note: null, shift: 0, ...words });
    let again: ReturnType<typeof setTimeout>, left = 45, turns = 200, shown: string | null = null;
    const look = () => call(`/api/songs/${song}/lyrics`, { signal: stop.signal }).then(async (r) => {
      if (!r.ok) throw new Error(String(r.status));
      const { source, raw, shift, pauses, looking, listening } = await r.json(), read = raw ? parseLyrics(raw) : null, is = `${source}\n${raw}\n${JSON.stringify(pauses)}\n${!!looking}\n${!!listening}`;
      if (looking && left--) again = setTimeout(look, 2000);           // better ones, or the first, are on their way
      else if (listening && turns--) again = setTimeout(look, 5000);   // the AI has yet to say when each word is sung
      if (is === shown) return;
      shown = is;
      set(read ? { lines: read.timed, pauses, plain: read.timed ? null : read.plain, shift, note: source === "heard" ? "Written down by listening, so some words may be wrong." : null }
        : { note: looking ? "Looking for the lyrics" : listening ? "Listening to this song to find its words" : NOTE[source] ?? NOTE.unknown });
    }).catch(() => { if (!stop.signal.aborted && !shown) set({ note: "The lyrics could not be loaded." }); });
    void look();
    return () => { stop.abort(); clearTimeout(again); };
  }, [song, written]);

  const many = state?.song === song ? state?.lines?.filter((l) => l.text).length ?? 0 : 0, of = `${song} ${to} ${many}`;
  useEffect(() => {
    if (!song || !to || !many) return;
    let gone = false;
    void call(`/api/songs/${song}/second?to=${to}`).then((r) => (r.ok ? r.json() : null)).then((a) => { if (!gone && a?.lines?.length === many) setSecond({ of, lines: a.lines }); }).catch(() => { /* the next line is shown instead */ });
    return () => { gone = true; };
  }, [song, to, many, of]);

  const setShift = useCallback((to: number) => {
    const by = Math.max(-60, Math.min(60, Math.round(to * 100) / 100));
    setState((s) => s && { ...s, shift: by });
    clearTimeout(saving.current);
    saving.current = setTimeout(() => void call(`/api/songs/${song}/lyrics`, { method: "PATCH", body: JSON.stringify({ shift: by }) }).catch(() => { /* still moved here */ }), 400);
  }, [song]);
  return useMemo(() => {
    if (!state || state.song !== song) return null;
    const { shift } = state, found = second?.of === of ? [...second.lines] : null, lines = found && state.lines ? state.lines.map((l) => { const its = l.text && found.shift(); return its ? { ...l, second: its } : l; }) : state.lines;
    return { ...state, setShift, lines: lines && withBreaks(!shift ? lines : lines.map((l) => ({ ...l, time: l.time + shift, words: l.words?.map((w) => ({ ...w, at: w.at + shift })) })), state.pauses?.map((p) => ({ from: p.from + shift, until: p.until + shift, gone: p.gone.map((g) => g + shift) as Pause["gone"] }))) };
  }, [state, song, setShift, second, of]);
}

/** A song's learned rhythm; null while there is none, and then its beats are found as it plays. */
export function useRhythm(song: string | null): Rhythm | null {
  const [state, setState] = useState<{ song: string; map: Rhythm } | null>(null);
  useEffect(() => {
    if (!song) return;
    let again: ReturnType<typeof setTimeout>, left = 60, gone = false;
    const look = async () => {
      const answer = await call(`/api/songs/${song}/rhythm`).catch(() => null);
      if (gone) return;
      if (answer?.status === 200) { const text = await answer.text(); if (!gone) setState({ song, map: unpack(text) }); }
      else if (answer?.status === 202 && left--) again = setTimeout(look, 1500);
    };
    void look();
    return () => { gone = true; clearTimeout(again); };
  }, [song]);
  return state && state.song === song ? state.map : null;
}

/** What is seen in a song's video all through it, for the lyrics that stand in it; asked for only when they do. */
export function useStudy(song: string | null, wanted: boolean): Study | null {
  const [state, setState] = useState<{ song: string; study: Study | null } | null>(null);
  useEffect(() => {
    if (!song || !wanted) return;
    let again: ReturnType<typeof setTimeout>, left = 60, gone = false;
    const look = async () => {
      const answer = await call(`/api/songs/${song}/scenes`).catch(() => null);
      if (gone) return;
      if (answer?.status === 200) { const cells = new Uint8Array(await answer.arrayBuffer()); if (!gone) setState({ song, study: unpackStudy(cells) }); }
      else if (answer?.status === 202 && left--) again = setTimeout(look, 3000);
    };
    void look();
    return () => { gone = true; clearTimeout(again); };
  }, [song, wanted]);
  return state && state.song === song ? state.study : null;
}

/** Whether a song's singer was taken out of it: "waiting" while that is being done, null until it is known. */
export function useParts(song: string | null): "here" | "waiting" | "none" | null {
  const [state, setState] = useState<{ song: string; is: "here" | "waiting" | "none" } | null>(null);
  useEffect(() => {
    if (!song) return;
    let again: ReturnType<typeof setTimeout>, left = 400, gone = false;
    const look = async () => {
      const answer = await call(`/api/songs/${song}/parts`).catch(() => null);
      if (gone) return;
      if (answer) setState({ song, is: answer.status === 200 ? "here" : answer.status === 202 ? "waiting" : "none" });
      if ((!answer || answer.status === 202) && left--) again = setTimeout(look, 5000);
    };
    void look();
    return () => { gone = true; clearTimeout(again); };
  }, [song]);
  return state && state.song === song ? state.is : null;
}
