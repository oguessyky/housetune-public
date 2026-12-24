import { cookieFor } from "../../../lib/door.ts";
import { nameOf, signOut } from "../../../lib/people.ts";

export const dynamic = "force-dynamic";

export const GET = async (request: Request) => Response.json({ name: await nameOf(request.headers.get("x-housetune-pass")!) }, { headers: { "cache-control": "no-store" } });
/** Signs this device out. */
export async function DELETE(request: Request) {
  await signOut(request.headers.get("x-housetune-session")!);
  return Response.json({ ok: true }, { headers: { "set-cookie": cookieFor("", request.headers) } });
}
