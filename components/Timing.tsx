"use client";
import { Popup, type Place } from "./Popup.tsx";

const STEP = 0.25;
/** For lyrics that come too early or too late: moved by ear while the song plays, and kept with it. */
export function Timing({ shift, onShift, at, onClose }: { shift: number; onShift: (to: number) => void; at: Place; onClose: () => void }) {
  return (
    <Popup at={at} name="Timing of the lyrics" onClose={onClose}>
      <p className="font-semibold">Timing of the lyrics</p>
      <div className="flex items-center justify-between gap-2 py-3">
        <button className="switch" onClick={() => onShift(shift - STEP)}>Earlier</button>
        <span className="tabular-nums" role="status">{shift ? `${shift > 0 ? "+" : "−"}${Math.abs(shift).toFixed(2)} s` : "As found"}</span>
        <button className="switch" onClick={() => onShift(shift + STEP)}>Later</button>
      </div>
      <p className="soft text-sm">Press while the song plays until the words fit. It is kept for this song.</p>
      {shift !== 0 && <button className="quiet text-sm" onClick={() => onShift(0)}>Put it back</button>}
    </Popup>
  );
}
