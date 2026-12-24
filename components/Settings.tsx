"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { LANGUAGES, type Language } from "../lib/caption.ts";
import { SAMPLE_BEAT, sampleAt, sampleIn } from "../lib/sample.ts";
import { BACKGROUNDS, STYLES, type Background, type Style } from "../lib/settings.ts";
import type { Song } from "../lib/songs.ts";
import { FAMILIES, TONES, familyOf, restingOf, timesOf, toneOf, type FamilyName, type Hues, type ThemeName, type Tone, type ToneName } from "../lib/theme.ts";
import { About } from "./About.tsx";
import { Backdrop } from "./Backdrop.tsx";
import { ask, save, saved } from "./kept.ts";
import { Lines } from "./Lines.tsx";

type Props = { language: Language | null; onLanguage: (to: string) => void; look: Style; onLook: (to: Style) => void; background: Background; onBackground: (to: Background) => void; canFlow: boolean; noFlow: () => void;
  theme: ThemeName; onTheme: (to: ThemeName) => void; tone: Tone; onTone: (to: ToneName) => void; onward: boolean; onOnward: (to: boolean) => void; hues: Hues; song: Song | null; /** What only this side has for whoever uses it. */ own: ReactNode };

function Choices<Id extends string>({ name, of, is, onPick }: { name: string; of: readonly { id: Id; name: string; says: string; off?: string | false; dots?: string[]; mini?: string }[]; is: Id; onPick: (to: Id) => void }) {
  return (
    <fieldset className="options">
      <legend>{name}</legend>
      {of.map((o) => (
        <label key={o.id} className="option">
          <input type="radio" name={name} checked={is === o.id} disabled={!!o.off} onChange={() => onPick(o.id)} />
          {o.mini && <i className="mini" data-mini={o.mini} aria-hidden="true" />}
          <span><b>{o.name}</b>{o.dots && <span className="dabs" aria-hidden="true">{o.dots.map((d) => <i key={d} style={{ background: d }} />)}</span>}<span className="soft block text-sm">{o.off || o.says}</span></span>
        </label>
      ))}
    </fieldset>
  );
}

const nothing = () => null, stay = () => { /* the preview does not move the song */ };

/** The stage as it will be, small, with a made-up song that sings by itself. */
function Preview({ language, look, background, theme, tone, hues, song, noFlow }: Pick<Props, "language" | "look" | "background" | "theme" | "tone" | "hues" | "song" | "noFlow">) {
  const box = useRef<HTMLDivElement>(null), picture = useRef<HTMLImageElement>(null), began = useRef(0), [wide, setWide] = useState(0);
  const heard = useCallback(() => { began.current ||= performance.now(); return sampleAt(performance.now() - began.current); }, []);
  useLayoutEffect(() => {
    const fit = new ResizeObserver(([e]) => setWide(e.contentRect.width));
    fit.observe(box.current!);
    return () => fit.disconnect();
  }, []);
  const sample = useMemo(() => sampleIn(look === "caption" ? language?.id ?? null : null), [look, language]);
  const [w, h] = wide && wide < 480 ? [400, 330] : [960, 540], cover = background === "cover" && !!song?.cover, source = useCallback(() => picture.current, []);
  return (
    <div ref={box} className="preview" style={{ aspectRatio: `${w} / ${h}` }} role="img" aria-label="A preview of the lyrics and the background, with a made-up song">
      <div className="stage" inert data-low={look === "caption"} data-film={cover} data-ready="true" style={{ width: w, height: h, scale: String(wide / w) } as CSSProperties}>
        <Backdrop background={background} song={song} sleeve={look === "glow" || look === "caption"} picture={picture} hues={hues} theme={theme} tone={tone} playing analyser={nothing} rhythm={SAMPLE_BEAT} heard={heard} onUnsupported={noFlow} />
        {look !== "scene" && <div className={cover ? "veil" : background === "fluid" ? "shade" : ""} data-wide={look === "flow"} />}
        {look === "glow" && <div className="frame" />}
        <Lines key={look} look={look} lines={sample} translate={!!language} plain={null} heard={heard} onSeek={stay} source={source} />
      </div>
    </div>
  );
}

type Known = { plays: number; likes: string[] };
/** What plays after a list, and what was learned for it. */
function Next({ onward, onOnward }: Pick<Props, "onward" | "onOnward">) {
  const [known, setKnown] = useState<Known | null>(null), [sure, setSure] = useState(false);
  useEffect(() => { void ask<Known>("/api/plays").then(setKnown); }, []);
  return (
    <div className="options">
      <h2>What plays next</h2>
      <label className="part keep"><span>When a list ends, go on with songs you may like</span><input type="checkbox" className="onoff" role="switch" checked={onward} onChange={(e) => onOnward(e.target.checked)} /></label>
      <p className="soft leading-relaxed">Housetune learns from what you play to the end and what you skip. That stays in this Housetune, and only chooses songs for you.</p>
      {known && <p role="status" className="py-2">{!known.plays ? "Nothing learned yet. Play a few songs and it starts." : `Learned from ${known.plays} ${known.plays === 1 ? "play" : "plays"}.${known.likes.length ? ` You seem to like ${known.likes.join(", ")}.` : ""}`}</p>}
      {!!known?.plays && (sure ? <span className="flex items-center gap-3 text-sm">Forget all of it?
        <button className="switch" onClick={() => void ask<Known>("/api/plays", { method: "DELETE" }).then((a) => { if (a) setKnown(a); setSure(false); })}>Forget</button><button className="quiet" autoFocus onClick={() => setSure(false)}>Keep it</button></span>
        : <button className="quiet text-sm" onClick={() => setSure(true)}>Forget what I played</button>)}
    </div>
  );
}

/** What each person chooses for themselves, on this device. */
export function Settings({ language, onLanguage, look, onLook, background, onBackground, canFlow, noFlow, theme, onTheme, tone, onTone, onward, onOnward, hues, song, own }: Props) {
  const family = familyOf(tone), times = timesOf(tone), pick = (to: ToneName) => { if (familyOf(toneOf(to)).id === "classic") save("tint", to); onTone(to); };
  const behind = canFlow ? background : background === "fluid" ? "still" : background;
  return (
    <section className="page" data-on="true" aria-label="Settings">
      <div className="sheet">
        <header className="head"><h1>Settings</h1></header>
        <div className="chooser">
          <Preview language={language} look={look} background={behind} theme={theme} tone={tone} hues={hues} song={song} noFlow={noFlow} />
          <div>
            <Choices name="Lyrics" of={STYLES} is={look} onPick={onLook} />
            <div className="options">
              <label className="part keep"><span>Translation under each line</span>
                <select className="select" value={language?.id ?? "off"} disabled={look !== "caption"} onChange={(e) => onLanguage(e.target.value)}>
                  <option value="off">Off</option>{LANGUAGES.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select></label>
              <p className="soft text-sm">{look === "caption" ? "Shown when the lyrics or the video bring one along. Otherwise the next line stands there." : "Only Subtitle can show one: the other styles have no room for a second language. Choose Subtitle to use it."}</p>
            </div>
            <Choices name="Background" of={BACKGROUNDS.map((b) => ({ ...b, off: b.id === "fluid" && !canFlow && "This device cannot draw it." }))} is={behind} onPick={onBackground} />
            <p className="soft text-sm">When a song plays with its video, the video is the background.{background === "cover" && !song?.cover && " A song without a cover gets the plain one."}</p>
          </div>
        </div>
        <Choices name="Theme" of={FAMILIES.map((f) => ({ ...f, id: f.id as FamilyName, mini: f.id === "ocean" ? `ocean-${theme}` : f.id === "classic" ? `classic-${theme}` : f.id }))} is={family.id}
          onPick={(to) => pick(to === "classic" ? familyOf(toneOf(saved("tint"))).id === "classic" ? toneOf(saved("tint")).id : "cold" : to)} />
        {family.id === "classic" && <Choices name="Tint" of={TONES.filter((t) => familyOf(t).id === "classic").map((t: Tone) => ({ ...t, id: t.id as ToneName, dots: [-1, 0, 1].map((i) => `oklch(${theme === "dark" ? 0.78 : 0.6} ${(0.12 * t.much).toFixed(3)} ${restingOf(t)[0] + i * Math.min(60, t.reach * 0.6)})`) }))} is={toneOf(tone.id).id} onPick={pick} />}
        {!tone.only && <Choices name={times.name} of={[{ id: "dark", name: times.dark, says: family.id === "ocean" ? "The moon on the water, and a sea that glows." : "For the evening, and next to a video." }, { id: "light", name: times.light, says: family.id === "ocean" ? "Sun in clear water, and warm sand." : "For a bright room." }]} is={theme} onPick={onTheme} />}
        <Next onward={onward} onOnward={onOnward} />
        {own}
        <About />
      </div>
    </section>
  );
}
