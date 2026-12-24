import type { CSSProperties } from "react";

const BARS = 34;
/** Strokes like the ones a song is drawn with, low, as sound is before it starts. `n` makes each one different. */
const strokes = (n: number) => Array.from({ length: BARS }, (_, i) => {
  const high = 0.16 + 0.3 * Math.abs(Math.sin(i * 0.55 + n * 1.7) * Math.sin(i * 0.17 + n));
  return `M${i + 0.5} ${(0.5 - high).toFixed(3)}V${(0.5 + high).toFixed(3)}`;
}).join("");
const Wave = ({ n, wide, high }: { n: number; wide: number; high: number }) => (
  <svg className="wave" viewBox={`0 0 ${BARS} 1`} preserveAspectRatio="none" style={{ width: `${wide}%`, height: high, "--turn": n } as CSSProperties} aria-hidden="true"><path d={strokes(n)} /></svg>
);

/** Shown where a list is on its way: its rows as sound at rest. `square` is the size of the picture each will have. */
export const Resting = ({ rows = 7, square = 44 }: { rows?: number; square?: number }) => (
  <div className="resting" role="status" aria-label="Loading">
    {Array.from({ length: rows }, (_, i) => (
      <div key={i} className="blank" style={{ minHeight: square + 16 }}>
        {square > 0 && <span className="blank-cover" style={{ width: square, height: square }}><Wave n={i + 9} wide={64} high={square * 0.5} /></span>}
        <span className="grid flex-1 gap-2"><Wave n={i} wide={34 + ((i * 17) % 23)} high={14} /><Wave n={i + 4} wide={16 + ((i * 11) % 13)} high={9} /></span>
      </div>
    ))}
  </div>
);

/** The same where lyrics are on their way: a column of lines around the star that marks the sung one. */
export const RestingWords = () => (
  <div className="resting resting-words" role="status" aria-label="Looking for the lyrics">
    {[52, 70, 88, 62, 46].map((wide, i) => (
      <span key={i} data-mid={i === 2}>{i === 2 && <svg className="rest-star" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 0Q10.900 9.100 20 10 10.900 10.900 10 20 9.100 10.900 0 10 9.100 9.100 10 0z" /></svg>}
        <Wave n={i} wide={wide} high={i === 2 ? 34 : 22} /></span>
    ))}
  </div>
);
