import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { query } from "./db.ts";
import { EARS_KEY } from "./folders.ts";

// A computer that is stronger than the server may do the listening (D79, D95). Its address is typed in Settings.

const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
function kindOf(host: string): "home" | "tailnet" | null {
  if (/^[a-z0-9-]+\.[a-z0-9-]+\.ts\.net$/.test(host)) return "tailnet";
  const [a, b] = IPV4.exec(host)?.slice(1).map(Number) ?? [];
  if (a === 100 && b >= 64 && b < 128) return "tailnet";
  return a === 10 || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168) ? "home" : null;
}
/** Where a helper is, from what someone typed: an address at home or in the tailnet, or the computer's name there. Null for anything else, so that songs are never sent to the internet. */
export function helperAt(said: string, tailnet: string | null): string | null {
  const [, host, port = "8000"] = /^(?:http:\/\/)?([a-z0-9.-]+)(?::(\d{1,5}))?\/?$/.exec(said.trim().toLowerCase()) ?? [];
  if (!host || !Number(port) || Number(port) > 65535) return null;
  const whole = !host.includes(".") && host !== "localhost" && tailnet ? `${host}.${tailnet}` : host, at = `http://${whole}:${port}`;
  return kindOf(whole) && URL.canParse(at) ? at : null;
}

export const viaTailnet = (url: URL) => kindOf(url.hostname) === "tailnet";
/** Asks a listening AI. On a NAS what is in the tailnet is reached through the Tailscale beside Housetune, which is given the whole address. */
export function through(url: URL, options: http.RequestOptions, then?: (answer: http.IncomingMessage) => void): http.ClientRequest {
  const way = process.env.HOUSETUNE_TAILNET_WAY;
  return way && viaTailnet(url) ? http.request(new URL(way), { ...options, path: url.href, headers: { ...options.headers, host: url.host } }, then) : http.request(url, options, then);
}
/** A short question: what it answers, or null when nobody does within some seconds. */
export const asks = (url: URL, options: http.RequestOptions, patience = 2500) => new Promise<{ status: number; body: string } | null>((done) => {
  const ask = through(url, { ...options, signal: AbortSignal.timeout(patience) }).on("error", () => done(null));
  ask.on("response", (answer) => { let body = ""; answer.setEncoding("utf8").on("data", (d) => { if (body.length < 10_000) body += d; }).on("error", () => done(null)).on("end", () => done({ status: answer.statusCode!, body })); }).end();
});
/** Whether a helper is there, and has the same key. Nothing of a song is sent for it. */
export async function reach(at: string, key: string): Promise<"ready" | "key" | "away"> {
  const answer = await asks(new URL("/", at), { method: "POST", headers: { authorization: `Bearer ${key}`, "content-length": 0 } }, 5000);
  return answer?.status === 401 ? "key" : answer?.status === 404 ? "ready" : "away";
}

/** What Housetune shows a listening AI, so that nobody else can use it. `own` in the settings: made here once, and kept where the one on the server finds it. */
export function earsKey(said: Record<string, string | undefined> = process.env): string | null {
  if (said.HOUSETUNE_EARS_KEY !== "own") return said.HOUSETUNE_EARS_KEY || null;
  try {
    mkdirSync(path.dirname(EARS_KEY), { recursive: true });
    writeFileSync(EARS_KEY, randomBytes(24).toString("hex"), { flag: "wx", mode: 0o644 });
  } catch (e) { if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e; }
  const key = readFileSync(EARS_KEY, "utf8").trim();
  if (!/^[0-9a-f]{48}$/.test(key)) throw new Error("the key of the listening AI is damaged: delete it, and a new one is made");
  return key;
}

const NAME = "helper";
/** Each of them has a whole song in the server's memory while it works on it, so there is an end to it. */
export const MOST_HELPERS = 3;
/** Before there could be more than one (D108) only its address was kept. */
export const helpersIn = (value: unknown): string[] => (Array.isArray(value) ? value : [value]).filter((v): v is string => typeof v === "string").slice(0, MOST_HELPERS);
/** With one more, or null when there are enough. */
export const withHelper = (all: string[], at: string): string[] | null => (all.includes(at) ? all : all.length < MOST_HELPERS ? [...all, at] : null);
/** Whether the server works as well while a computer helps (D151): yes, until somebody turns it off. */
export const alongsideIn = (value: unknown): boolean => value !== false;
export const alongside = async (): Promise<boolean> => alongsideIn((await query<{ value: unknown }>("select value from settings where name = 'server helps too'"))[0]?.value);
export const keepAlongside = (on: boolean) => query("insert into settings (name, value) values ('server helps too', $1) on conflict (name) do update set value = $1", [JSON.stringify(on)]);
export const helpers = async (): Promise<string[]> => helpersIn((await query<{ value: unknown }>("select value from settings where name = $1", [NAME]))[0]?.value);
export const keepHelpers = (all: string[]) => (all.length ? query("insert into settings (name, value) values ($1, $2) on conflict (name) do update set value = $2", [NAME, JSON.stringify(all)]) : query("delete from settings where name = $1", [NAME]));
