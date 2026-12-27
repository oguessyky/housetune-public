import { lastIn } from "../../../lib/devices.ts";
import { keepLast, lastOf } from "../../../lib/last.ts";
import { ADMIN } from "../../../lib/side.ts";

export const dynamic = "force-dynamic";
/** Everybody on the admin's side is the admin; on the other side it is whoever signed in. */
const who = (request: Request) => (ADMIN ? "admin" : request.headers.get("x-housetune-pass")!);

/** What whoever asks played last, on any of their devices; null when nothing yet. */
export const GET = async (request: Request) => Response.json({ last: await lastOf(who(request)) }, { headers: { "cache-control": "no-store" } });
/** `{"song", "at", "device", "queue"}`, while a song plays and when it stops. */
export async function PUT(request: Request) {
  const last = lastIn(await request.json().catch(() => null));
  if (!last) return Response.json({ error: "That is not a place in a song." }, { status: 400 });
  return (await keepLast(who(request), last)) ? Response.json({ ok: true }) : Response.json({ error: "No such song." }, { status: 404 });
}
