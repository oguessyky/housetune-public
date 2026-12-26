import { cookieFor } from "../../../lib/door.ts";
import { signIn } from "../../../lib/people.ts";
import { tooOften } from "../../../lib/secret.ts";

/** `{"name", "password"}`. It never says which of the two is wrong. */
export async function POST(request: Request) {
  const asked = (await request.json().catch(() => null)) as { name?: unknown; password?: unknown } | null, { name, password } = asked ?? {};
  if (typeof name !== "string" || typeof password !== "string" || !name.trim() || !password || name.length > 200 || password.length > 200) return Response.json({ error: "Fill in your username and your password." }, { status: 400 });
  const wait = tooOften(name, request.headers);
  if (wait) return Response.json({ error: `Too many tries. Wait ${wait > 90 ? `${Math.ceil(wait / 60)} minutes` : `${wait} seconds`}, then try again.` }, { status: 429, headers: { "retry-after": String(wait) } });
  const value = await signIn(name, password);
  return value ? Response.json({ ok: true }, { headers: { "set-cookie": cookieFor(value, request.headers), "cache-control": "no-store" } })
    : Response.json({ error: "That username and password do not go together." }, { status: 401 });
}
