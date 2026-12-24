import { changePassword, choosePassword, isPassword, stampNow } from "../../../lib/admin-password.ts";
import { enterCookie, inFor } from "../../../lib/guard.ts";
import { passwordProblem } from "../../../lib/password-rules.ts";
import { secret, tooOften } from "../../../lib/secret.ts";

export const dynamic = "force-dynamic";

const no = (status: number, error: string, more: Record<string, string> = {}) => Response.json({ error }, { status, headers: { "cache-control": "no-store", ...more } });
const letIn = (request: Request) => Response.json({ ok: true }, { headers: { "cache-control": "no-store",
  "set-cookie": enterCookie(inFor(secret(), request.headers.get("x-housetune-pass")!, stampNow()!, Date.now()), request.headers) } });
async function asked(request: Request) {
  const { password, old, first } = ((await request.json().catch(() => null)) ?? {}) as { password?: unknown; old?: unknown; first?: unknown };
  return { password: typeof password === "string" ? password.slice(0, 300) : "", old: typeof old === "string" ? old.slice(0, 300) : "", first: first === true };
}
function slow(request: Request): Response | null {
  const wait = tooOften("the admin", request.headers);
  return wait ? no(429, `Too many tries. Wait ${wait > 90 ? `${Math.ceil(wait / 60)} minutes` : `${wait} seconds`}, then try again.`, { "retry-after": String(wait) }) : null;
}

/** The way in: `{"password"}`, or with `"first": true` to choose one when there is none. */
export async function POST(request: Request) {
  const { password, first } = await asked(request), late = slow(request);
  if (late) return late;
  if (!request.headers.get("x-housetune-pass")) return no(400, "Open Housetune's own page first.");
  if (first) {
    const problem = passwordProblem(password, "admin");
    if (problem) return no(400, problem);
    return (await choosePassword(password)) ? letIn(request) : no(409, "A password was chosen already. Open the page again to sign in.");
  }
  return stampNow() !== null && (await isPassword(password)) ? letIn(request) : no(401, "That is not the password.");
}
/** Another password: `{"old", "password"}`. Every other browser has to sign in again. */
export async function PATCH(request: Request) {
  const { password, old } = await asked(request), late = slow(request), problem = passwordProblem(password, "admin");
  if (late) return late;
  if (problem) return no(400, problem);
  if (!request.headers.get("x-housetune-pass")) return no(400, "Open Housetune's own page first.");
  return (await changePassword(old, password)) ? letIn(request) : no(403, "The password you have now is not right.");
}
/** Signs this browser out. */
export const DELETE = (request: Request) => Response.json({ ok: true }, { headers: { "set-cookie": enterCookie("", request.headers) } });
