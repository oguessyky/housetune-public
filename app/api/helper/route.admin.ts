import { tailnetOf } from "../../../lib/addresses.ts";
import { earsKey, helper, helperAt, keepHelper, reach } from "../../../lib/helper.ts";

export const dynamic = "force-dynamic";

/** The computer that helps with the listening: where it is, whether it is there now, and the key it has to have. */
export async function GET() {
  const key = earsKey(), at = await helper();
  return Response.json({ key, at, is: at && key ? await reach(at, key) : null, tailnet: tailnetOf() }, { headers: { "cache-control": "no-store" } });
}
/** `{"address"}`: the computer at home or in the tailnet that helps from now on. */
export async function PUT(request: Request) {
  const { address } = ((await request.json().catch(() => null)) ?? {}) as { address?: unknown };
  const at = typeof address === "string" ? helperAt(address.slice(0, 200), tailnetOf()) : null;
  if (!at) return Response.json({ error: "That is not the address of a computer at home or in your tailnet. It looks like 100.64.0.7." }, { status: 400 });
  await keepHelper(at);
  return GET();
}
export async function DELETE() { await keepHelper(null); return GET(); }
