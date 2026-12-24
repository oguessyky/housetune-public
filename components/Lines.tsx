"use client";
import type { Study } from "../lib/scene.ts";
import type { Style } from "../lib/settings.ts";
import { Caption } from "./Caption.tsx";
import { Scene, type Source } from "./Scene.tsx";
import { Words } from "./Words.tsx";

type Props = Omit<Parameters<typeof Words>[0], "look"> & { look: Style; source: () => Source; study?: Study | null; translate: boolean };

/** The lyrics in the style that was chosen. Without times there is nothing to follow, so they are a page to read. */
export function Lines({ look, source, study = null, translate, ...words }: Props) {
  if (words.lines && look === "scene") return <Scene lines={words.lines} heard={words.heard} source={source} study={study} />;
  if (words.lines && look === "caption") return <Caption lines={words.lines} heard={words.heard} translate={translate} />;
  return <Words look={look === "flow" ? "flow" : "glow"} {...words} />;
}
