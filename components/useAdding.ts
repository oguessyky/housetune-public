"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ScanState } from "../lib/library.ts";
import { ask, call } from "./kept.ts";

/** Bringing files in. It goes on, and says so, whichever page is open. */
export function useAdding(onChanged: () => void) {
  const [scan, setScan] = useState<(ScanState & { learning: number }) | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [over, setOver] = useState(false);
  const busy = useRef(false), watching = useRef(false);

  const watch = useCallback(async (start = false) => {
    const look = (method = "GET") => ask<ScanState & { learning: number }>("/api/scan", { method });
    let state = await look(start ? "POST" : "GET");
    setScan(state);
    if (watching.current) return;
    watching.current = true;
    let ran = state?.running;
    while (state?.running || state?.learning) {
      await new Promise((r) => setTimeout(r, state!.running ? 700 : 2000));
      state = await look();
      setScan(state);
      if (ran && !state?.running) onChanged();
      ran = state?.running;
    }
    watching.current = false;
  }, [onChanged]);
  useEffect(() => { void watch(); }, [watch]);

  const add = useCallback(async (files: File[]) => {
    if (busy.current || !files.length) return;
    busy.current = true;
    const went: string[] = [];
    for (const [i, file] of files.entries()) {
      setAdding(`Adding ${i + 1} of ${files.length}: ${file.name}`);
      const why = await call(`/api/upload?name=${encodeURIComponent(file.name)}`, { method: "POST", body: file })
        .then(async (r) => (r.ok ? null : ((await r.json()).error as string)))
        .catch(() => "It could not be sent. Is Housetune still running?");
      if (why) went.push(`${file.name}: ${why}`);
    }
    busy.current = false;
    setAdding(null); setProblems(went); onChanged(); void watch();
  }, [onChanged, watch]);

  useEffect(() => {
    const files = (e: DragEvent) => e.dataTransfer?.types.includes("Files");
    const drag = (e: DragEvent) => { if (files(e)) { e.preventDefault(); setOver(true); } };
    const leave = (e: DragEvent) => { if (!e.relatedTarget) setOver(false); };
    const drop = (e: DragEvent) => { if (!files(e)) return; e.preventDefault(); setOver(false); void add([...(e.dataTransfer?.files ?? [])]); };
    addEventListener("dragover", drag); addEventListener("dragleave", leave); addEventListener("drop", drop);
    return () => { removeEventListener("dragover", drag); removeEventListener("dragleave", leave); removeEventListener("drop", drop); };
  }, [add]);

  const learning = scan?.learning ? `Learning the rhythm of ${scan.learning} ${scan.learning === 1 ? "song" : "songs"}` : null;
  const status = over ? "Drop to add these songs" : adding ?? (scan?.running ? `Looking through your music: ${scan.looked} files so far` : scan?.error ?? learning);
  return { status, adding: !!adding, scanning: !!scan?.running, problems, dismiss: () => setProblems([]), add, watch };
}
export type Adding = ReturnType<typeof useAdding>;
