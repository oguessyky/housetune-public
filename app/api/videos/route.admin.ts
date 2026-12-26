import { allowLarger, videoSizes } from "../../../lib/films.ts";

export const dynamic = "force-dynamic";

/** Whether videos larger than 720p are played as they are, and how far their smaller copies are. */
export const GET = async () => Response.json(await videoSizes(), { headers: { "cache-control": "no-store" } });
/** `{"larger"}`: whether they may be. */
export async function PATCH(request: Request) {
  const { larger } = ((await request.json().catch(() => null)) ?? {}) as { larger?: unknown };
  if (typeof larger !== "boolean") return Response.json({ error: "Say whether it is on or off." }, { status: 400 });
  await allowLarger(larger);
  return GET();
}
