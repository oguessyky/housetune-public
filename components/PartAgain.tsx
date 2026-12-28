"use client";
import { useEffect, useRef, useState } from "react";
import { partFrom, sayPart, type Part } from "../lib/fix.ts";
import { sayTime } from "../lib/edit-lines.ts";
import { Icon } from "./Icon.tsx";
import { call } from "./kept.ts";

const LOST = "That did not work. Is Housetune still running?";
type Props = { lines: { time: number; text: string }[]; /** Where the list opens. */ near: number | null; /** Which lines are being sung, for a look beside it. */ now?: number | null; onPlay: (at: number) => void; /** Where it is sent, and what is sent with the part. */ to: string; onSent: () => void; onClose: () => void };

/** The admin picks the lines that are still wrong, from the first to the last, and Housetune listens to them again (D171). */
export function PartAgain({ lines, near, now, onPlay, to, onSent, onClose }: Props) {
  const [ends, setEnds] = useState<[number, number] | null>(null), [open, setOpen] = useState(true), [note, setNote] = useState<string | null>(null), [busy, setBusy] = useState(false), list = useRef<HTMLOListElement>(null), first = useRef(near);
  useEffect(() => {      // it opens where the admin was
    const at = first.current, i = at === null ? -1 : lines.findLastIndex((l) => l.time <= at + 0.3), box = list.current, row = box?.children[i] as HTMLElement | undefined;
    if (box && row) box.scrollTop = row.offsetTop - box.offsetTop - box.clientHeight / 3;
    box?.focus({ preventScroll: true });
  }, [lines]);
  const press = (i: number) => { setNote(null); if (!ends || !open) { setEnds([i, i]); setOpen(true); } else if (i === ends[0]) setEnds(null); else { setEnds([Math.min(i, ends[0]), Math.max(i, ends[0])]); setOpen(false); } };
  const part: Part | null = ends && partFrom(lines, ...ends), many = ends ? ends[1] - ends[0] + 1 : 0;
  const send = async () => {
    setBusy(true);
    const got = await call(to, { method: "POST", body: JSON.stringify({ part }) }).then((r) => r.json() as Promise<{ error?: string }>).catch(() => null);
    setBusy(false);
    if (got && !got.error) onSent(); else setNote(got?.error ?? LOST);
  };
  return <section className="part-again" aria-label="Listen to a part again">
    <h2>Which part is still wrong?</h2>
    <p className="soft">Press its first line, then its last one. For a single line, press only that one.</p>
    <ol ref={list} tabIndex={-1}>{lines.map((l, i) => { const is = !!ends && i >= ends[0] && i <= ends[1]; return <li key={i}><button aria-pressed={is} data-now={now === l.time} data-end={is && ends.includes(i) ? true : undefined} onClick={() => press(i)}><span>{sayTime(l.time).replace(/\.\d+$/, "")}</span><span>{l.text}</span></button></li>; })}</ol>
    <div className="answers"><p role="status">{note ? <span style={{ color: "var(--lamp)" }}>{note}</span> : part ? <><b>{sayPart(part)}</b> <span className="soft">{many === 1 ? "1 line" : `${many} lines`}</span></> : <span className="soft">No part is picked yet.</span>}</p>
    <div className="line-more">
      <button className="switch strong" disabled={!part || busy} onClick={() => void send()}>Listen to it again</button>
      <button className="switch inline-flex items-center gap-2" disabled={!part} onClick={() => onPlay(part!.from)}><Icon name="play" size={16} />Hear it</button>
      <button className="quiet" onClick={onClose}>Never mind</button>
    </div></div>
  </section>;
}
