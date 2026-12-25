import { fixesOf, MOST_WAITING, report, suggest } from "../../../../../../lib/fixes.ts";
import { isId } from "../../../../../../lib/songs.ts";

type Context = { params: Promise<{ id: string }> };
const who = (request: Request) => request.headers.get("x-housetune-pass")!, none = () => Response.json({ error: "No such song." }, { status: 404 });
const list = async (person: string, song: string, status = 200) => Response.json({ fixes: await fixesOf(person, song) }, { status, headers: { "cache-control": "no-store" } });
const SAYS = { unclear: ["Say what is wrong, or change a line first.", 400], same: ["Nothing is different from the lyrics that are there.", 409], many: [`You have ${MOST_WAITING} waiting. Wait for an answer first.`, 409], none: ["No such song.", 404] } as const;

/** What one sent in about this song. */
export async function GET(request: Request, { params }: Context) { const { id } = await params; return isId(id) ? list(who(request), id) : none(); }
/** `{"text": "..."}` suggests other lyrics; `{"report": {"what": "words", "at": 83.4, "said": "..."}}` says that something is wrong. Both wait for the admin (D145). */
export async function POST(request: Request, { params }: Context) {
  const { id } = await params, body = (await request.json().catch(() => null)) as { text?: unknown; report?: unknown } | null;
  if (!isId(id)) return none();
  const said = body?.report !== undefined ? await report(who(request), id, body.report) : await suggest(who(request), id, body?.text);
  return said === "sent" ? list(who(request), id, 201) : Response.json({ error: SAYS[said][0] }, { status: SAYS[said][1] });
}
