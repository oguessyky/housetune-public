import type { Line } from "./lrc.ts";
import type { Rhythm } from "./rhythm.ts";

const EACH = 0.42, HOLD = 1.3;
/** A made-up song for the preview in the settings; the word after a * is held. */
export const SAMPLE: Line[] = ([
  [1, "Paper boats across the *floor"],
  [5.4, "Carry every light we *own"],
  [9.8, "*Slow the river finds the door"],
  [14.4, "Stay until the *stars have grown"],
  [19, "Nobody is far from *home"],
] as const).map(([time, text]) => {
  let at: number = time;
  const pieces = text.match(/\S+\s*/g)!;
  const words = pieces.map((piece) => { const held = piece.startsWith("*"), word = { text: held ? piece.slice(1) : piece, at }; at += held ? HOLD : EACH; return word; });
  return { time, text: text.replace("*", ""), words };
});

const SECOND: Record<string, string[]> = {
  "zh-Hans": ["纸船漂过地板", "带上我们所有的光", "慢慢地，河找到了门", "留到星星都长大", "没有人离家太远"],
  "zh-Hant": ["紙船漂過地板", "帶上我們所有的光", "慢慢地，河找到了門", "留到星星都長大", "沒有人離家太遠"],
  ms: ["Perahu kertas merentas lantai", "Bawa semua cahaya kita", "Perlahan sungai menemui pintu", "Tunggu hingga bintang membesar", "Tiada siapa jauh dari rumah"],
  id: ["Perahu kertas melintasi lantai", "Bawa semua cahaya kita", "Perlahan sungai menemukan pintu", "Tinggallah sampai bintang besar", "Tak ada yang jauh dari rumah"],
  ja: ["紙の舟が床をわたる", "持てるだけの灯りを持って", "川はゆっくり扉を見つける", "星が育つまでここにいて", "誰も家から遠くない"],
  ko: ["종이배가 마루를 건너", "우리의 모든 빛을 싣고", "강은 천천히 문을 찾고", "별이 자랄 때까지 머물러", "아무도 집에서 멀지 않아"],
  es: ["Barcos de papel por el suelo", "Lleva toda nuestra luz", "Lento el río halla la puerta", "Quédate hasta que crezcan las estrellas", "Nadie está lejos de casa"],
  fr: ["Des bateaux de papier au sol", "Emporte toutes nos lumières", "Lentement la rivière trouve la porte", "Reste jusqu'aux grandes étoiles", "Personne n'est loin de chez soi"],
};
/** The same with a translation; for someone who reads English the song is a Chinese one. */
export const sampleIn = (language: string | null): Line[] => (!language ? SAMPLE : language === "en" ? SAMPLE.map((l, i) => ({ time: l.time, text: SECOND["zh-Hans"][i], second: l.text }))
  : SAMPLE.map((l, i) => ({ ...l, second: SECOND[language]?.[i] })));

/** Its beat, so the fluid has something to follow: two a second, the first of four the strongest. */
const every = (seconds: number, from: number, strength: number) => Array.from({ length: Math.floor((24 - from) / seconds) }, (_, i) => ({ at: from + i * seconds, strength }));
export const SAMPLE_BEAT: Rhythm = {
  tempo: 120, width: 1, parts: [9.6, 18.8], step: 24,
  beats: every(0.5, 0, 0.7).map((b, i) => ({ ...b, strength: i % 4 ? 0.55 : 0.95, bar: i % 4 === 0 })),
  hits: { low: every(1, 0, 0.9), mid: every(1, 0.5, 0.7), high: every(0.5, 0.25, 0.4) }, levels: { low: [0.6, 0.6], mid: [0.5, 0.5], high: [0.4, 0.4] },
};

/** Where the preview is after this many milliseconds: it starts again by itself. */
export const sampleAt = Object.assign((ms: number) => (ms / 1000) % 24, { length_: 24 });
