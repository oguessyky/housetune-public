import { requestsOf, withdraw } from "../../../../lib/requests.ts";

/** Takes back what one asked for, while it waits. */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = request.headers.get("x-housetune-pass")!;
  await withdraw(me, (await params).id);
  return Response.json({ requests: await requestsOf(me) });
}
