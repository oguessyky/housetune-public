"use client";
import { useEffect, useRef } from "react";
import { familyOf, type ThemeName, type Tone, type ToneName } from "../lib/theme.ts";
import { Themes } from "./Settings.tsx";

/** Whoever has not chosen a theme in this browser is asked once, when they are in (D176). The page behind shows each one as it is picked. */
export function FirstTheme({ tone, theme, onTone, onDone }: { tone: Tone; theme: ThemeName; onTone: (to: ToneName) => void; onDone: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => { const it = box.current!; if (!it.open) it.showModal(); it.querySelector<HTMLInputElement>("input:checked")?.focus(); }, []);
  return <dialog ref={box} className="first-theme" aria-labelledby="first-theme" onClose={onDone}>
    <h2 id="first-theme">Choose your theme</h2>
    <p className="soft">The page changes as you choose. Ocean and Classic turn light or dark when this device does.</p>
    <Themes tone={tone} theme={theme} onTone={onTone} />
    <div className="first-done"><p className="soft text-sm">You can change it at any time in Settings.</p><button className="switch strong" onClick={() => box.current?.close()}>Use {familyOf(tone).name}</button></div>
  </dialog>;
}
