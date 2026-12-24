const OWN_NAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * Why a request is refused, or null when it is answered. On a PC the port is published to it only;
 * this stops other websites open in the same browser from using the app through it.
 * `names`: what this side is called in the tailnet or, for the listening side, on the internet (lib/addresses.ts).
 */
export function refusal(method: string, headers: Headers, names: string[] = []): string | null {
  const host = headers.get("host") ?? "";
  const name = host.replace(/:\d+$/, "").toLowerCase();
  if (!OWN_NAMES.has(name) && !names.includes(name)) return "This address is not the app's own.";

  const site = headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none" && headers.get("sec-fetch-mode") !== "navigate")
    return "Another site cannot use the app.";

  if (method !== "GET" && method !== "HEAD") {
    let from = "";
    try { from = new URL(headers.get("origin") ?? "").host; } catch { /* no origin, or "null" */ }
    if (from !== host) return "Changes are taken only from the app's own page.";
  }
  return null;
}
