"use client";
import { useEffect, useState, type FormEvent } from "react";
import { MOST_LETTERS, toEdit } from "../lib/lrc.ts";
import type { Song } from "../lib/songs.ts";
import { ask, call } from "./kept.ts";

const LOST = "They could not be saved. Is Housetune still running?";
/** What was typed and not saved yet: a press beside the box closes it, and nothing of it is lost. */
const drafts = new Map<string, string>();

type Now = { source: string; raw: string | null };
/** The words of a song, to paste or put right (D113). */
export function OwnWords({ song, onDone }: { song: Song; onDone: (says: string) => void }) {
  const [now, setNow] = useState<{ own: boolean; text: string } | null>(null), [text, setText] = useState(drafts.get(song.id) ?? ""), [note, setNote] = useState<string | null>(null), [busy, setBusy] = useState(false), at = `/api/songs/${song.id}/lyrics`;
  useEffect(() => {
    let still = true;
    void ask<Now>(at).then((a) => {
      if (!still) return;
      if (!a) { setNote("The lyrics could not be loaded. Is Housetune still running?"); return; }
      const text = toEdit(a.raw);
      setNow({ own: a.source === "own", text }); setText(drafts.get(song.id) ?? text);
    });
    return () => { still = false; };
  }, [at, song.id]);
  const type = (to: string) => { setText(to); drafts.set(song.id, to); };
  const save = async (method: "PUT" | "DELETE") => {
    setBusy(true);
    const answer = await call(at, { method, ...(method === "PUT" && { body: JSON.stringify({ text }) }) }).then((r) => r.json() as Promise<Partial<Now> & { error?: string }>).catch(() => null);
    setBusy(false);
    if (!answer || answer.error) { setNote(answer?.error ?? LOST); return; }
    drafts.delete(song.id);
    onDone(method === "DELETE" ? "The found ones are back." : "Saved.");
  };
  return (
    <form className="grid gap-2" onSubmit={(e: FormEvent) => { e.preventDefault(); void save("PUT"); }}>
      <textarea className="field" value={text} disabled={!now} maxLength={MOST_LETTERS} spellCheck={false} placeholder={now ? "Paste the words here, one line for each line that is sung" : "Looking for the words"} aria-label={`Lyrics of ${song.title}`} onChange={(e) => type(e.target.value)} />
      <p className="soft text-sm">Lines you leave alone keep their time. Lyrics with times, like [01:23.45], can be pasted too.</p>
      <div className="flex flex-wrap items-center gap-3">
        <button className="switch strong" disabled={busy || !now || !text.trim() || text === now.text}>Save</button>
        {now?.own && <button type="button" className="quiet text-sm" disabled={busy} onClick={() => void save("DELETE")}>Go back to the found ones</button>}
      </div>
      {note && <p role="alert" className="text-sm" style={{ color: "var(--lamp)" }}>{note}</p>}
    </form>
  );
}
