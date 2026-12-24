import { scan, scanState } from "../../../lib/library.ts";
import { toLearn } from "../../../lib/rhythms.ts";

export const dynamic = "force-dynamic";

const state = async () => ({ ...scanState(), learning: await toLearn() });

export const GET = async () => Response.json(await state());

export async function POST() {
  void scan();
  return Response.json(await state(), { status: 202 });
}
