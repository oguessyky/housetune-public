import { isShared, shareSong } from "../../../../../lib/requests.ts";
import { listenAddress } from "../../../../../lib/secret.ts";
import { isId } from "../../../../../lib/songs.ts";

type Context = { params: Promise<{ id: string }> };
const none = () => Response.json({ error: "No such song." }, { status: 404 });

/** Whether invited people hear this song, and where they listen: a link to it has their address. */
export async function GET(_: Request, { params }: Context) {
  const { id } = await params, shared = isId(id) ? await isShared(id) : null;
  return shared === null ? none() : Response.json({ shared, ...listenAddress() }, { headers: { "cache-control": "no-store" } });
}
/** `{"shared": true}` or false. It then goes before what is chosen for all songs. */
export async function PUT(request: Request, { params }: Context) {
  const { id } = await params, shared = ((await request.json().catch(() => null)) as { shared?: unknown } | null)?.shared;
  if (typeof shared !== "boolean") return Response.json({ error: "Say yes or no." }, { status: 400 });
  return isId(id) && (await shareSong(id, shared)) ? Response.json({ shared }) : none();
}
