import { MOST_WAITING, ask, mayAsk, requestsOf } from "../../../lib/requests.ts";

export const dynamic = "force-dynamic";
const who = (request: Request) => request.headers.get("x-housetune-pass")!;
const list = async (person: string, status = 200) => Response.json({ requests: await requestsOf(person), asks: await mayAsk(person) }, { status, headers: { "cache-control": "no-store" } });

export const GET = (request: Request) => list(who(request));
/** `{"song": "a YouTube link, or a song's name"}`. It waits until the admin answers. */
export async function POST(request: Request) {
  const said = await ask(who(request), ((await request.json().catch(() => null)) as { song?: unknown } | null)?.song);
  if (said === "sent") return list(who(request), 201);
  return Response.json({ error: { unclear: "Write a song's name and who sings it, or paste its YouTube link.", again: "You asked for that one already.", "not-you": "You cannot ask for songs here.", blocked: "That one cannot be asked for here.", unnamed: "Write the song’s name and who sings it beside the link.",
    many: `You have ${MOST_WAITING} songs waiting. Take one back, or wait for an answer.` }[said] }, { status: said === "unclear" || said === "unnamed" ? 400 : said === "blocked" || said === "not-you" ? 403 : 409 });
}
