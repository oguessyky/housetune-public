"use client";
import { usePathname } from "next/navigation";
import { useLayoutEffect } from "react";
import { drawings, wayBack } from "../lib/adrift.ts";
import { dressOf } from "../lib/theme.ts";
import { saved } from "./kept.ts";

const SAYS = {
  lost: ["This page is not here", "The address may be mistyped, or what it led to was taken away."],
  broken: ["Something went wrong", "This page stopped working. Your music and your playlists are safe."],
} as const;

/** What stands in for a page that is not here, or that broke: a picture in the theme that is worn, and the way back. It says nothing of what happened inside. */
export function Adrift({ why, onRetry }: { why: keyof typeof SAYS; onRetry?: () => void }) {
  const back = wayBack(usePathname() ?? "/"), [title, says] = SAYS[why];
  // when the server could not make the page, the browser makes it, and the script in app/layout.tsx that puts the theme on does not run
  useLayoutEffect(() => {
    const worn = document.documentElement.dataset;
    if (!worn.theme) Object.assign(worn, dressOf(saved("theme"), saved("tone"), matchMedia("(prefers-color-scheme: dark)").matches));
  }, []);
  return (
    <main className="house gate">
      <div className="stage"><div className="still" /><div className="adrift" aria-hidden="true" dangerouslySetInnerHTML={{ __html: drawings(why) }} /></div>
      <section className="welcome">
        <p className="brand">Housetune</p>
        <h1>{title}</h1>
        <p className="soft leading-relaxed">{says}</p>
        <p className="flex flex-wrap gap-3 pt-6">
          {onRetry && <button className="switch strong" onClick={onRetry}>Try again</button>}
          {/* a whole new page, so nothing that broke is taken along */}
          <a className={`switch inline-flex items-center ${onRetry ? "" : "strong"}`} href={back.to}>{back.says}</a>
        </p>
      </section>
    </main>
  );
}
