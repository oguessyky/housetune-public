import { shared } from "../../../../lib/shares.ts";

export async function GET(_: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params, found = /^[\w-]{10}$/.test(code) ? await shared(code) : null;
  return found ? Response.json(found) : Response.json({ error: "This link leads nowhere any more." }, { status: 404 });
}
