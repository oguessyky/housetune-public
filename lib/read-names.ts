// Run by itself, as `node read-names.ts`, so the dictionaries' memory is given back when it is done.
// In: [{ id, names }] as JSON. Out: [{ id, readings }].
import { reader } from "./readings.ts";

let text = "";
for await (const chunk of process.stdin) text += chunk;
const read = await reader();
process.stdout.write(JSON.stringify((JSON.parse(text) as { id: string; names: string[] }[]).map(({ id, names }) => ({ id, readings: read(names) }))));
