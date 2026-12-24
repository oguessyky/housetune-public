"use client";
import { useEffect, useState } from "react";
import { ask } from "./kept.ts";

/** Who is signed in on the listening side, and the way out. */
export function Account() {
  const [name, setName] = useState<string | null>(null);
  useEffect(() => { void ask<{ name: string }>("/api/me").then((a) => setName(a?.name ?? null)); }, []);
  return (
    <div className="options">
      <h2>{name ? `You are ${name}` : "You"}</h2>
      <p className="soft leading-relaxed">You stay signed in on this device. For a new password, ask whoever invited you for a new link.</p>
      <button className="switch my-2" onClick={() => void ask("/api/me", { method: "DELETE" }).then(() => location.assign("/"))}>Sign out here</button>
    </div>
  );
}
