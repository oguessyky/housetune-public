import { cookieFor } from "../../../lib/door.ts";
import { passwordProblem } from "../../../lib/password-rules.ts";
import { nameProblem } from "../../../lib/password.ts";
import { invited, join } from "../../../lib/people.ts";
import { tooOften } from "../../../lib/secret.ts";

const no = (error: string, status: number) => Response.json({ error }, { status });
const USED = "This link was used already, or it is too old. Ask for a new one.";

/** `{"code", "name", "password"}`: uses an invite up. One for a new password needs no name. */
export async function POST(request: Request) {
  const asked = (await request.json().catch(() => null)) as { code?: unknown; name?: unknown; password?: unknown } | null, { code, name, password } = asked ?? {};
  if (typeof code !== "string" || !/^[\w-]{8,64}$/.test(code)) return no(USED, 410);
  if (tooOften(code, request.headers)) return no("Too many tries. Wait a minute, then try again.", 429);
  const known = await invited(code);
  if (!known) return no(USED, 410);
  const who = known.name ?? name, wrong = nameProblem(who) ?? passwordProblem(password, who as string);
  if (wrong) return no(wrong, 400);
  const made = await join(code, who as string, password as string);
  if (made === "used") return no(USED, 410);
  if (made === "taken") return no("Someone here has that name already. Choose another.", 409);
  return Response.json({ ok: true }, { headers: { "set-cookie": cookieFor(made.value, request.headers), "cache-control": "no-store" } });
}
