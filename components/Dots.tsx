"use client";
import { useEffect, useState } from "react";
import { dotsAt, type Pause } from "../lib/breaks.ts";

/** Nobody sings: three dots that stand still. One goes at each time the server gave, the right one first, and the last as the singing starts. */
export function Dots({ gone, heard }: { gone: Pause["gone"]; heard: () => number }) {
  const [left, setLeft] = useState(3);
  useEffect(() => {
    let request = 0;
    const look = () => { setLeft(dotsAt(heard(), gone).filter(Boolean).length); request = requestAnimationFrame(look); };
    look();
    return () => cancelAnimationFrame(request);
  }, [gone, heard]);
  return <span className="dots" role="img" aria-label="Nobody sings here">{[0, 1, 2].map((i) => <i key={i} data-gone={i >= left} />)}</span>;
}
