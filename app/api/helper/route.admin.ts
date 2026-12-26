import { tailnetOf } from "../../../lib/addresses.ts";
import { MOST_HELPERS, alongside, earsKey, helperAt, helpers, keepAlongside, keepHelpers, reach, withHelper } from "../../../lib/helper.ts";

export const dynamic = "force-dynamic";

/** The computers that help with the listening: where they are, whether each is there now, and the key they have to have. */
export async function GET() {
  const key = earsKey(), all = await helpers();
  return Response.json({ key, helpers: key ? await Promise.all(all.map(async (at) => ({ at, is: await reach(at, key) }))) : [], most: MOST_HELPERS, alongside: await alongside(), tailnet: tailnetOf() }, { headers: { "cache-control": "no-store" } });
}
const addressIn = async (request: Request) => {
  const { address } = ((await request.json().catch(() => null)) ?? {}) as { address?: unknown };
  return typeof address === "string" ? helperAt(address.slice(0, 200), tailnetOf()) : null;
};
/** `{"address"}`: one more computer at home or in the tailnet that helps from now on. */
export async function PUT(request: Request) {
  const at = await addressIn(request);
  if (!at) return Response.json({ error: "That is not the address of a computer at home or in your tailnet. It looks like 100.64.0.7." }, { status: 400 });
  const all = withHelper(await helpers(), at);
  if (!all) return Response.json({ error: `${MOST_HELPERS} computers can help at once. Remove one first.` }, { status: 409 });
  await keepHelpers(all);
  return GET();
}
/** `{"alongside"}`: whether the server prepares songs too while a computer helps. */
export async function PATCH(request: Request) {
  const { alongside: on } = ((await request.json().catch(() => null)) ?? {}) as { alongside?: unknown };
  if (typeof on !== "boolean") return Response.json({ error: "Say whether it is on or off." }, { status: 400 });
  await keepAlongside(on);
  return GET();
}
/** `{"address"}`: that one does not help any more. */
export async function DELETE(request: Request) {
  const at = await addressIn(request);
  await keepHelpers((await helpers()).filter((h) => h !== at));
  return GET();
}
