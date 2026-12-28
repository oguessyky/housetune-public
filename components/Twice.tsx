"use client";
import { useState } from "react";

/** A button that removes something, and asks before it does (D177). Keeping it comes last: that is where the first press was. */
export function Twice({ of, className, asks, onYes }: { of: string; className: string; asks: string; onYes: () => void }) {
  const [sure, setSure] = useState(false);
  if (!sure) return <button className={className} aria-label={`Remove ${of}`} onClick={() => setSure(true)}>Remove</button>;
  return <span className="twice" role="group" aria-label={`Remove ${of}?`} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setSure(false); } }}>
    <span className="soft text-sm">{asks}</span>
    <button className="switch" onClick={() => { setSure(false); onYes(); }}>Remove</button>
    <button className="quiet" autoFocus onClick={() => setSure(false)}>Keep it</button>
  </span>;
}
