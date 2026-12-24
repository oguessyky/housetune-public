import { ADMIN } from "../lib/side.ts";

const HELP = "https://oguessyky.github.io/housetune-public/", HOME = "https://github.com/oguessyky/housetune-public/blob/main";

/** Whose Housetune is, and what may be done with it: on both sides, so that whoever is invited can read it too. */
export function About() {
  return (
    <div className="options">
      <h2>Help and licence</h2>
      {ADMIN && <p className="soft">This is Housetune {process.env.HOUSETUNE_VERSION}.</p>}
      <p className="soft leading-relaxed">Copyright 2026 oguessyky. For personal, non-commercial use only. So are the songs and videos in it, which belong to the people who made them.</p>
      <p className="flex flex-wrap gap-x-5"><a className="quiet underline" href={HELP} target="_blank" rel="noreferrer">How to use it</a>
        <a className="quiet underline" href={`${HOME}/LICENSE`} target="_blank" rel="noreferrer">Read the licence</a>
        <a className="quiet underline" href={`${HOME}/THIRD-PARTY.md`} target="_blank" rel="noreferrer">What it is made with</a></p>
    </div>
  );
}
