import { removeLink } from "../../../../lib/links.ts";

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  return (await removeLink((await params).id)) ? new Response(null, { status: 204 })
    : Response.json({ error: "This link cannot be removed: its song is in the library." }, { status: 409 });
}
