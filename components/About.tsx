const HELP = "https://oguessyky.github.io/housetune-public/", HOME = "https://github.com/oguessyky/housetune-public/blob/main";

/** Whose Housetune is, and what may be done with it: on both sides, so that whoever is invited can read it too. */
export function About() {
  return (
    <div className="options">
      <h2>Help and licence</h2>
      <p><a className="quiet underline" href={HELP} target="_blank" rel="noreferrer">How to set it up and use it</a></p>
      <p className="soft leading-relaxed">Copyright 2026 oguessyky. Housetune is for personal, non-commercial use only. The songs and videos in it belong to the people who made them, and are for personal use only too.</p>
      <p className="flex flex-wrap gap-x-5"><a className="quiet underline" href={`${HOME}/LICENSE`} target="_blank" rel="noreferrer">Read the licence</a>
        <a className="quiet underline" href={`${HOME}/THIRD-PARTY.md`} target="_blank" rel="noreferrer">What it is made with</a></p>
    </div>
  );
}
