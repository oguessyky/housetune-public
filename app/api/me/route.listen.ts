import { cookieFor } from "../../../lib/door.ts";
import { nameProblem } from "../../../lib/password.ts";
import { callMe, meOf, signOut } from "../../../lib/people.ts";

export const dynamic = "force-dynamic";

export const GET = async (request: Request) => Response.json(await meOf(request.headers.get("x-housetune-pass")!), { headers: { "cache-control": "no-store" } });
/** `{"name": "..."}`: what they want to be called, for their own eyes. An empty one goes back to the username. */
export async function PATCH(request: Request) {
  const name = ((await request.json().catch(() => null)) as { name?: unknown } | null)?.name, wrong = typeof name === "string" && !name.trim() ? null : nameProblem(name);
  return wrong ? Response.json({ error: wrong }, { status: 400 }) : Response.json(await callMe(request.headers.get("x-housetune-pass")!, name as string));
}
/** Signs this device out. */
export async function DELETE(request: Request) {
  await signOut(request.headers.get("x-housetune-session")!);
  return Response.json({ ok: true }, { headers: { "set-cookie": cookieFor("", request.headers) } });
}
