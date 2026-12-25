// Run by itself, as `node read-names.ts`, so the dictionaries' memory is given back when it is done.
// In: [{ id, names }] as JSON. Out: [{ id, readings }].
import { reader, sayer } from "./readings.ts";

// In: { language, lines } gives the lines of a song as they sound instead.
let text = "";
for await (const chunk of process.stdin) text += chunk;
const asked = JSON.parse(text) as { id: string; names: string[] }[] | { language: string; lines: string[] };
if (!Array.isArray(asked)) {
  const say = await sayer();
  process.stdout.write(JSON.stringify(asked.lines.map((line) => say(line, asked.language))));
  process.exit();
}
const read = await reader();
process.stdout.write(JSON.stringify(asked.map(({ id, names }) => ({ id, readings: read(names) }))));
