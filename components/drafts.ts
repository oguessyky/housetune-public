import type { Row } from "../lib/edit-lines.ts";

/** Lyrics that were changed and not saved yet: another page may be opened meanwhile, and nothing is lost. `raw`: the ones they were made from. */
export type Work = { raw: string | null; rows: Row[]; before: Row[][]; /** Who sent in what it began with. */ fix?: { id: string; who: string; words: boolean } };
export const drafts = new Map<string, Work>();
/** What the page for a song's lyrics opens with, once: a part to look at, or what somebody suggested. */
export const opens = new Map<string, { at?: number; fix?: { id: string; raw: string | null; who: string } }>();
