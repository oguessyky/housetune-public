"use client";
import type { ReactNode } from "react";

/** One row: what it is and how it stands. What is seldom needed is behind it. `calls`: something there needs someone. */
export function Fold({ name, state, calls = false, open = false, children }: { name: string; state?: string | null; calls?: boolean; open?: boolean; children: ReactNode }) {
  return (
    <details className="fold" open={open || undefined}>
      <summary><h2>{name}</h2>{state && <span data-calls={calls}>{state}</span>}</summary>
      <div>{children}</div>
    </details>
  );
}
