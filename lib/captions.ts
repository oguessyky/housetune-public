import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Heard } from "./align.ts";
import type { Language, Subtitle } from "./caption.ts";
import { piecesOf } from "./singing.ts";
import { linkOf } from "./youtube.ts";

type Event = { tStartMs?: number; segs?: { utf8?: string; tOffsetMs?: number }[] };

/** The words in YouTube's captions, each with its time, and which caption it was in. */
export function heardIn(json: string): (Heard & { line: number })[] {
  let events: Event[];
  try { events = JSON.parse(json).events ?? []; } catch { return []; }
  const parts = events.flatMap((e, line) => (e.segs ?? []).map((s) => ({ line, at: ((e.tStartMs ?? 0) + (s.tOffsetMs ?? 0)) / 1000,
    text: (s.utf8 ?? "").replace(/\[[^\]]*\]|♪/g, " ").trim() }))).filter((p) => p.text);
  return parts.flatMap(({ line, at, text }, i) => {
    const pieces = piecesOf(text).map((p) => p.trim()), room = Math.min((parts[i + 1]?.at ?? Infinity) - at, pieces.length * 0.35);
    return pieces.map((p, n) => ({ line, at: at + (Math.max(0, room) * n) / pieces.length, text: p }));
  });
}

/** What YouTube heard in a video, in the language it is in. Only a small text comes over; empty when there is none. */
export const captionsOf = async (video: string) => heardIn((await textOf(video, ["--write-auto-subs", "--sub-langs", ".*-orig"])) ?? "");

/** The subtitles that people wrote for a video in one language; empty when there are none. */
export async function subtitlesOf(video: string, { asked }: Pick<Language, "asked"> | { asked: string[] }): Promise<Subtitle[]> {
  let events: (Event & { dDurationMs?: number })[];
  try { events = JSON.parse((await textOf(video, ["--write-subs", "--sub-langs", asked.join(",")])) ?? "{}").events ?? []; } catch { return []; }
  return events.map((e) => ({ from: (e.tStartMs ?? 0) / 1000, to: ((e.tStartMs ?? 0) + (e.dDurationMs ?? 3000)) / 1000,
    text: (e.segs ?? []).map((s) => s.utf8 ?? "").join("").replace(/[♪♫]/g, " ").replace(/\s+/g, " ").trim().slice(0, 300) })).filter((s) => s.text);
}

/** What stands below a video. */
export const describedBy = (video: string) => new Promise<string>((done, fail) => {
  const run = spawn(/*turbopackIgnore: true*/ process.env.HOUSETUNE_YTDLP ?? "yt-dlp", ["--ignore-config", "--no-playlist", "--no-warnings", "--quiet", "--js-runtimes", "node",
    "--skip-download", "--print", "%(description)j", "--", linkOf(video)], { stdio: ["ignore", "pipe", "ignore"], timeout: 60_000 });
  let out = "";
  run.stdout.setEncoding("utf8").on("data", (d: string) => { if (out.length < 100_000) out += d; });
  run.on("error", fail);
  run.on("close", (code) => { try { const said: unknown = JSON.parse(out); done(typeof said === "string" ? said : ""); } catch { fail(new Error(`yt-dlp stopped (${code})`)); } });
});

async function textOf(video: string, what: string[]): Promise<string | null> {
  const dir = path.join(/*turbopackIgnore: true*/ tmpdir(), `captions-${randomUUID()}`);
  await mkdir(dir);
  try {
    await new Promise<void>((done, fail) => {
      const run = spawn(/*turbopackIgnore: true*/ process.env.HOUSETUNE_YTDLP ?? "yt-dlp", ["--ignore-config", "--no-playlist", "--no-warnings", "--quiet", "--js-runtimes", "node",
        "--skip-download", ...what, "--sub-format", "json3", "--output", path.join(/*turbopackIgnore: true*/ dir, "c"), "--", linkOf(video)],
      { stdio: ["ignore", "ignore", "pipe"], timeout: 60_000 });
      let errors = "";
      run.stderr.on("data", (d) => { errors = (errors + d).slice(-500); });
      run.on("error", fail);
      run.on("close", (code) => (code === 0 ? done() : fail(new Error(errors.trim() || `yt-dlp stopped (${code})`))));
    });
    const name = (await readdir(dir)).find((n) => n.endsWith(".json3"));
    return name ? await readFile(path.join(/*turbopackIgnore: true*/ dir, name), "utf8") : null;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
