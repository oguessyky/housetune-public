import { PARTY, cookieFor } from "../../../../lib/door.ts";
import { codeIn } from "../../../../lib/party.ts";
import { joinParty } from "../../../../lib/parties.ts";
import { nameProblem } from "../../../../lib/password.ts";
import { tooManyCodes } from "../../../../lib/secret.ts";

const no = (error: string, status: number) => Response.json({ error }, { status });

/** `{"code", "name"}`: joins the party on a screen. It opens nothing but the list of songs to ask for. */
export async function POST(request: Request) {
  const asked = (await request.json().catch(() => null)) as { code?: unknown; name?: unknown } | null, code = codeIn(asked?.code), name = asked?.name;
  if (tooManyCodes(request.headers)) return no("Too many tries. Wait a moment, then try again.", 429);
  const wrong = nameProblem(name);
  if (!code) return no("The code has 6 letters and numbers. It is on the screen.", 400);
  if (wrong) return no(wrong, 400);
  const made = await joinParty(code, name as string);
  if (made === "over") return no("There is no party with that code. Look at the screen again.", 404);
  if (made === "full") return no("This party is full.", 409);
  if (made === "taken") return no("Someone here has that name already. Choose another.", 409);
  return Response.json({ ok: true }, { headers: { "set-cookie": cookieFor(made.value, request.headers, PARTY), "cache-control": "no-store" } });
}
