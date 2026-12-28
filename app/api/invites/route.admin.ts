import { invite } from "../../../lib/people.ts";
import { isId } from "../../../lib/songs.ts";

/** `{"note": "for whom", "asks": false}`, where they may ask for songs unless it says no (D175), or `{"person": id}` for a new password. The code is told once, and only its hash is kept. */
export async function POST(request: Request) {
  const asked = (await request.json().catch(() => null)) as { note?: unknown; person?: unknown; asks?: unknown } | null, person = asked?.person;
  const note = typeof asked?.note === "string" ? asked.note.replace(/\p{Cc}+/gu, " ").trim().slice(0, 40) : "";
  if (person !== undefined && (typeof person !== "string" || !isId(person))) return Response.json({ error: "There is no such person." }, { status: 404 });
  if (person === undefined && !note) return Response.json({ error: "Write who it is for, so that you know them by it." }, { status: 400 });
  const made = await invite(note, person ?? null, asked?.asks !== false);
  return made ? Response.json(made, { status: 201, headers: { "cache-control": "no-store" } }) : Response.json({ error: "There is no such person." }, { status: 404 });
}
