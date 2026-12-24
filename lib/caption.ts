import type { Line } from "./lrc.ts";

/** A line as a subtitle: with its translation under it, or else with the line that comes next. */
export type Caption = Omit<Line, "second"> & { second: string | null; translated: boolean };
/** `asked`: what YouTube calls the language. */
export const LANGUAGES = [
  { id: "en", name: "English", asked: ["en.*"] },
  { id: "zh-Hans", name: "简体中文", asked: ["zh-Hans.*", "zh-CN", "zh"] },
  { id: "zh-Hant", name: "繁體中文", asked: ["zh-Hant.*", "zh-TW", "zh-HK"] },
  { id: "ms", name: "Bahasa Melayu", asked: ["ms.*"] },
  { id: "id", name: "Bahasa Indonesia", asked: ["id.*"] },
  { id: "ja", name: "日本語", asked: ["ja.*"] },
  { id: "ko", name: "한국어", asked: ["ko.*"] },
  { id: "es", name: "Español", asked: ["es.*"] },
  { id: "fr", name: "Français", asked: ["fr.*"] },
] as const;
export type Language = (typeof LANGUAGES)[number];
export const languageOf = (id: string | null) => LANGUAGES.find((l) => l.id === id) ?? null;
/** Whether a song that is sung in `sung` needs no translation into it. */
export const alreadyIn = (to: string, sung: string | null) => !!sung && to.split("-")[0] === sung.split("-")[0];
/** The first choice: the language of the device. */
export function languageFor(device: string): Language | null {
  const [main] = device.split("-");
  return main === "zh" ? languageOf(/hant|tw|hk|mo/i.test(device) ? "zh-Hant" : "zh-Hans") : languageOf(main);
}

const TOGETHER = 0.05;       // two lines whose times are this near, in seconds, say the same in two languages

export function captions(lines: Line[], translate = true): Caption[] {
  const all: Caption[] = [];
  for (const line of lines) {
    const before = all.at(-1);
    if (before?.text && line.text && line.time - before.time <= TOGETHER) { if (translate && !before.translated) { before.second = line.text; before.translated = true; } }
    else all.push({ ...line, second: (translate && line.second) || null, translated: translate && !!line.second });
  }
  for (let i = all.length - 1, next: string | null = null; i >= 0; i--) {
    if (!all[i].translated) all[i].second = next;
    next = all[i].text || next;
  }
  return all;
}

export type Subtitle = { from: number; to: number; text: string };
/** For each line with words, what a video's own subtitles say while it is sung; null when they do not go with these lines. */
export function secondsFor(lines: Line[], subs: Subtitle[]): (string | null)[] | null {
  const found = lines.flatMap(({ time, text }, i) => {
    if (!text) return [];
    const end = Math.min(lines.find((l, n) => n > i && l.time > time + TOGETHER)?.time ?? time + 5, time + 12);
    // each subtitle goes with the line that has most of it
    const its = subs.filter((s) => { const both = Math.min(s.to, end) - Math.max(s.from, time); return both > (s.to - s.from) * 0.5 || both > (end - time) * 0.75; });
    return [its.map((s) => s.text).join(" ") || null];
  });
  return found.filter(Boolean).length >= Math.max(1, found.length * 0.4) ? found : null;
}
