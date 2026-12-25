import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { policyFor, stays } from "./lib/headers.ts";
import { check, checkPerson, refuse } from "./lib/secret.ts";
import { ADMIN } from "./lib/side.ts";

export async function proxy(request: NextRequest) {
  const verdict = ADMIN ? check(request) : await checkPerson(request);
  if (verdict.status !== 200 && !verdict.lost) return refuse(verdict);      // who is lost goes on to a page that says so (app/not-found.tsx), as nobody
  const headers = new Headers(request.headers);
  headers.delete("x-housetune-pass"); headers.delete("x-housetune-session"); headers.delete("x-housetune-door");      // only this file says who it is
  if (verdict.pass) { headers.set("x-housetune-pass", verdict.pass); headers.set("x-housetune-session", verdict.session ?? verdict.pass); }
  if (verdict.door) headers.set("x-housetune-door", verdict.door);
  // Next.js reads the word from here, and gives it to every script of its own
  const nonce = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64"), policy = policyFor(nonce, process.env.NODE_ENV === "development"), always = stays(request.headers);
  headers.set("content-security-policy", policy); headers.set("x-nonce", nonce);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("content-security-policy", policy);
  if (always) response.headers.set("strict-transport-security", always);
  for (const cookie of [verdict.cookie, verdict.also]) if (cookie) response.headers.append("set-cookie", cookie);
  return response;
}

// Uploads are left out because a body that passes through here is cut at 10 MB; that route makes
// the same check itself.
export const config = { matcher: ["/((?!_next/static|api/upload).*)"] };
