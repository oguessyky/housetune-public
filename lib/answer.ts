import { createHash } from "node:crypto";

/** A list for the page. The browser keeps it and asks each time whether it is still the same; then nothing is sent. */
export function answer(request: Request, what: unknown): Response {
  const text = JSON.stringify(what), tag = `W/"${createHash("sha256").update(text).digest("base64url").slice(0, 22)}"`;
  const headers = { "content-type": "application/json", "cache-control": "private, no-cache", etag: tag };
  const had = request.headers.get("if-none-match")?.split(/,\s*/).includes(tag);
  return new Response(had ? null : text, { status: had ? 304 : 200, headers });
}
