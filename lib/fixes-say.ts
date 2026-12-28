import type { Asked } from "./fixes.ts";
import { MOST_PARTS } from "./fixes.ts";

const SAYS = { unclear: ["Pick a part first.", 400], many: [`No more than ${MOST_PARTS} parts at once. Answer the report first.`, 409], away: ["No listening AI is set up, so nothing can listen to it again.", 409], none: ["That is not there any more.", 404] } as const;
/** What the admin is told when a part was to be listened to again. */
export const sayAsked = (is: Asked) => (is === "asked" ? Response.json({ asked: true }, { status: 201 }) : Response.json({ error: SAYS[is][0] }, { status: SAYS[is][1] }));
