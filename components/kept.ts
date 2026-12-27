/** What this browser remembers between visits. */
export const saved = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
export const save = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* not kept */ } };
/** What this tab played: a refresh finds its own again, and a new tab what was played last in any of them. */
export const savedHere = (key: string) => { try { const own = sessionStorage.getItem(key); if (own !== null) return own; } catch { /* as if there was none */ } return saved(key); };
export const saveHere = (key: string, value: string) => { save(key, value); try { sessionStorage.setItem(key, value); } catch { /* not kept */ } };
/** The short link this tab gave itself, to tell it from one that someone opens: a reload keeps it, another tab has none. */
export function ownLink(code?: string): string | null {
  try { if (code) sessionStorage.setItem("link", code); return sessionStorage.getItem("link"); } catch { return null; }
}
/** This browser among those of the same person, by a number that says nothing else (D163). */
export function deviceHere(): string {
  let is = saved("device");
  if (!is) { is = [...crypto.getRandomValues(new Uint8Array(12))].map((n) => n.toString(16).padStart(2, "0")).join(""); save("device", is); }
  return is;
}
export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export const clock = (s: number | null) =>
  s === null || !Number.isFinite(s) ? "–:––" : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Calls that carry the page's token, which `session` gives. A new one is fetched when it has ended. `out`: this browser may not come in any more. */
export function caller(session: string, out: () => void) {
  let token: Promise<string | null> | null = null;
  return async (url: string, options: RequestInit = {}): Promise<Response> => {
    for (let turn = 0; ; turn++) {
      const now = (token ??= fetch(session).then(async (r) => { if (r.status === 401) out(); return r.ok ? ((await r.json()) as { token: string }).token : null; }).catch(() => null));
      const answer = await fetch(url, { ...options, headers: { ...options.headers, authorization: `Bearer ${await now}` } });
      if (turn || (answer.status !== 401 && answer.status !== 429)) return answer;
      if (answer.status === 401) { if (token === now) token = null; } else await wait(Math.min(5, Number(answer.headers.get("retry-after")) || 1) * 1000);
    }
  };
}
/** Every call to Housetune goes through here. Who is signed out finds the page to sign in. */
export const call = caller("/api/session", () => location.reload());
export const ask = <T,>(url: string, options?: RequestInit): Promise<T | null> =>
  call(url, options).then((r) => (r.ok ? r.json() : null)).catch(() => null);
