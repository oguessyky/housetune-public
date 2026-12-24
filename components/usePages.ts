"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { joined, manyIn, waitFor, withSearch } from "../lib/paging.ts";
import type { Song } from "../lib/songs.ts";
import { call } from "./kept.ts";

const load = async (url: string, stop: AbortSignal) => {
  const answer = await call(url, { signal: stop });
  if (!answer.ok) throw new Error(String(answer.status));
  return answer.json();
};
const rest = (ms: number, stop: AbortSignal) => new Promise<void>((go) => { const t = setTimeout(go, ms); stop.addEventListener("abort", () => clearTimeout(t)); });

type Asked = Record<string, string | null>;
/**
 * A long list, a page at a time: the next one comes when the end of what is shown gets near. `of` is the name of the
 * list in the answer, `name` tells one row from another. When `version` changes what is shown is asked for again, all of
 * it, so nobody loses their place. A page that does not come is asked for again by itself.
 */
export function usePages<T, More = object>(at: string, asked: Asked, of: string, name: (row: T) => string, { version = 0 as number | string, wait = 0, on = true } = {}) {
  const which = withSearch(at, asked), [state, setState] = useState<{ which: string; rows: T[]; next: string | null; more: More } | null>(null), [failed, setFailed] = useState(false);
  const now = useRef(state), names = useRef(name), end = useRef<HTMLDivElement>(null), busy = useRef<string | null>(null);
  now.current = state; names.current = name;

  useEffect(() => {
    const stop = new AbortController(), shown = now.current?.which === which ? now.current.rows.length : 0;
    busy.current = null;
    void (async () => {
      if (wait && !shown) await rest(wait, stop.signal);
      for (let turn = 1; !stop.signal.aborted; turn++) {
        try {
          const { [of]: rows, next, ...more } = await load(withSearch(at, { ...asked, many: shown > manyIn(null) ? String(manyIn(String(shown))) : null }), stop.signal);
          if (stop.signal.aborted) return;
          busy.current = null; setFailed(false); setState({ which, rows, next, more });
          return;
        } catch { if (stop.signal.aborted) return; if (turn > 1) setFailed(true); await rest(waitFor(turn), stop.signal); }
      }
    })();
    return () => stop.abort();
    // `which` says all that is asked
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [which, version, of]);

  const next = state?.next ?? null;
  const more = useCallback(async (stop: AbortSignal) => {
    if (!next || busy.current === next) return;
    busy.current = next;
    for (let turn = 1; !stop.aborted; turn++) {
      try {
        const page = await load(withSearch(at, { ...asked, after: next }), stop);
        if (stop.aborted) break;
        setFailed(false); setState((s) => (s && s.which === which && s.next === next ? { ...s, rows: joined<T>(s.rows, page[of], names.current), next: page.next } : s));
        return;
      } catch { if (stop.aborted) break; if (turn > 1) setFailed(true); await rest(waitFor(turn), stop); }
    }
    if (busy.current === next) busy.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [which, next, of]);
  useEffect(() => {
    if (!next || !on || !end.current) return;
    const stop = new AbortController(), near = new IntersectionObserver(([e]) => { if (e.isIntersecting) void more(stop.signal); }, { rootMargin: "900px" });
    near.observe(end.current);
    return () => { near.disconnect(); stop.abort(); };
  }, [next, on, more]);

  const fresh = state?.which === which;
  return { rows: state?.rows ?? null, more: state?.more ?? null, next: fresh ? next : null, end, failed, fresh };
}

/** Something small that comes in one piece. When it does not come it is asked for again by itself; what is shown stays meanwhile. */
export function useAsked<T>(at: string, version: number | string = 0) {
  const [is, setIs] = useState<T | null>(null), [failed, setFailed] = useState(false);
  useEffect(() => {
    const stop = new AbortController();
    void (async () => {
      for (let turn = 1; !stop.signal.aborted; turn++) {
        try { const answer: T = await load(at, stop.signal); if (!stop.signal.aborted) { setIs(answer); setFailed(false); } return; }
        catch { if (stop.signal.aborted) return; if (turn > 1) setFailed(true); await rest(waitFor(turn), stop.signal); }
      }
    })();
    return () => stop.abort();
  }, [at, version]);
  return { is, failed };
}

type Whole<T> = { songs: T[]; count: number; length: number; all: boolean };
/** When a list that was started before it was all here is complete, what follows in it is too. */
export function useRest(player: { requeue: (list: string, songs: Song[]) => void }, list: string, songs: Song[] | null, all: boolean) {
  const { requeue } = player, part = useRef(false);
  useEffect(() => { if (songs && !all) part.current = true; else if (songs && part.current) { part.current = false; requeue(list, songs); } }, [songs, all, list, requeue]);
}

/** A list that is needed whole, such as a playlist that can be put in order: its first part is shown at once, and the rest follows by itself. */
export function useWhole<T extends { id: string }, More = object>(at: string, version: number | string) {
  const [state, setState] = useState<(Whole<T> & More) | null>(null), [failed, setFailed] = useState<false | "gone" | "lost">(false), [again, setAgain] = useState(0);
  useEffect(() => {
    const stop = new AbortController();
    void (async () => {
      let songs: T[] = [];
      for (let from: number | null = 0, turn = 1; from !== null && !stop.signal.aborted;) {
        try {
          const answer = await call(withSearch(at, { from: from ? String(from) : "0" }), { signal: stop.signal });
          if (answer.status === 404) { setFailed("gone"); return; }
          if (!answer.ok) throw new Error(String(answer.status));
          const { songs: part, next, ...more } = await answer.json();
          if (stop.signal.aborted) return;
          songs = joined(songs, part, (s: T) => s.id); from = next; turn = 1;
          setFailed(false);
          // while it is loaded again what is there stays until there is as much
          setState((s) => (next !== null && s && s.songs.length > songs.length ? s : { ...more, songs, all: next === null }));
        } catch { if (stop.signal.aborted) return; if (turn > 1) setFailed("lost"); await rest(waitFor(turn++), stop.signal); }
      }
    })();
    return () => stop.abort();
  }, [at, version, again]);
  const change = useCallback((songs: T[]) => setState((s) => s && { ...s, songs, count: songs.length }), []);
  return { list: state, failed, change, reload: useCallback(() => setAgain((n) => n + 1), []) };
}
