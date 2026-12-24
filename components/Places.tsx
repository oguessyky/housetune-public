"use client";
import type { ReactNode } from "react";
import { BURGERS } from "../lib/burgers.ts";
import { familyOf, type Tone } from "../lib/theme.ts";
import { Popup, type Place } from "./Popup.tsx";

/** Three lines, as this theme would draw them. */
export const Burger = ({ tone, size = 22 }: { tone: Tone; size?: number }) => (
  <svg className="burger" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
    {BURGERS[familyOf(tone).id].map(({ line, on }) => <g key={line}><path className="run" d={line} />{on && <path className="on" d={on} />}</g>)}
  </svg>
);

/** On a phone: the pages that are not opened all the time. It closes with whatever is chosen. */
export const MorePlaces = ({ at, onClose, children }: { at: Place; onClose: () => void; children: ReactNode }) => (
  <Popup at={at} name="More pages" className="places" onClose={onClose}><div className="grid gap-1" style={{ padding: 0 }} onClick={onClose}>{children}</div></Popup>
);
