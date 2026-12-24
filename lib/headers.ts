// What a browser is told about every page, for its own protection.

/** Where things may come from. `nonce`: a word made for this one page. Only scripts that carry it run, so one that somebody managed to write into the page does not. */
export const policyFor = (nonce: string, development = false) => [
  "default-src 'self'",
  `script-src 'self' 'nonce-${nonce}'${development ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

/** For a year a browser that came here safely comes back no other way. Not for this PC: there it would hold for every program on it. */
export const stays = (headers: Headers) =>
  headers.get("x-forwarded-proto") === "https" && !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(headers.get("host") ?? "") ? "max-age=31536000" : null;
