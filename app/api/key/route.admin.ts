import { dropKey, newKey, ownKey } from "../../../lib/secret.ts";

export const dynamic = "force-dynamic";

const who = (request: Request) => request.headers.get("x-housetune-pass");
const say = (key: { key: string; until: number } | null) => Response.json(key ? { key: key.key, until: new Date(key.until).toISOString() } : { key: null }, { headers: { "cache-control": "no-store" } });
const nobody = () => Response.json({ error: "This key belongs to nobody in particular." }, { status: 400 });

/** The key of whoever asks. A program asks with the one it has, and gets the next one in the week when both work. */
export const GET = (request: Request) => { const me = who(request); return me ? say(ownKey(me)) : nobody(); };
/** Makes a key, or a new one: the one before stops at once. */
export const POST = (request: Request) => { const me = who(request); return me ? say(newKey(me)) : nobody(); };
export const DELETE = (request: Request) => { const me = who(request); if (!me) return nobody(); dropKey(me); return say(null); };
