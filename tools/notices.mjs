// Writes the list of npm packages in THIRD-PARTY.md again, from what is installed: `node tools/notices.mjs`.
// Run it after `npm install` changes something. It asks nobody: names, versions, licences and links come from each
// package's own package.json in node_modules. The image is Linux (Dockerfile: Alpine), so a part made for one kind of
// computer is listed as Linux has it; such a part is not installed on a Windows PC, and package-lock.json tells of it.
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), paper = path.join(root, "THIRD-PARTY.md");
const json = (...at) => JSON.parse(readFileSync(path.join(root, ...at), "utf8"));
const lock = json("package-lock.json").packages, own = json("package.json");

const allows = (list, value) => !list || (list.includes(value) || list.every((v) => v.startsWith("!"))) && !list.includes(`!${value}`);
const inImage = (p) => allows(p.os, "linux") && allows(p.libc, "musl") && (allows(p.cpu, "x64") || allows(p.cpu, "arm64"));

/** Where Node finds a package that another one asks for: beside it first, then further up. */
function find(name, from) {
  for (let at = from; ; at = at.slice(0, Math.max(0, at.lastIndexOf("/node_modules/")))) {
    const place = `${at && `${at}/`}node_modules/${name}`;
    if (lock[place]) return place;
    if (!at) return null;
  }
}

/** Everything these need, and everything that needs in turn. */
function closure(names, found = new Set()) {
  const next = names.map((name) => [name, ""]);
  while (next.length) {
    const [name, from] = next.pop(), place = find(name, from);
    if (!place || found.has(place) || !inImage(lock[place])) continue;
    found.add(place);
    const { dependencies, optionalDependencies } = lock[place];
    for (const needed of Object.keys({ ...dependencies, ...optionalDependencies })) next.push([needed, place]);
  }
  return found;
}

function linkOf(name, { homepage, repository }) {
  const from = homepage || (typeof repository === "string" ? repository : repository?.url) || "";
  const link = from.replace(/^git\+/, "").replace(/^(git|ssh):\/\/(git@)?/, "https://").replace(/^git@([^:]+):/, "https://$1/").replace(/\.git$/, "");
  if (/^https?:\/\/[^\s|]+$/.test(link)) return link;
  return /^(github:)?[\w.-]+\/[\w.-]+$/.test(link) ? `https://github.com/${link.replace("github:", "")}` : `https://www.npmjs.com/package/${name}`;
}

const unread = [], paperless = [];
function row(place) {
  const name = place.slice(place.lastIndexOf("node_modules/") + 13), here = existsSync(path.join(root, place, "package.json"));
  if (!here && !lock[place].optional) throw new Error(`${name} is not installed: run npm install first`);
  const p = here ? json(place, "package.json") : lock[place];
  if (!here) unread.push(name);
  else if (!readdirSync(path.join(root, place)).some((f) => /^(licen[cs]e|copying)/i.test(f))) paperless.push(name);
  const licence = typeof p.license === "string" ? p.license : p.license?.type ?? p.licenses?.map((l) => l.type).join(", ");
  return `| ${name} | ${p.version} | ${licence || "Not confirmed: the package does not say"} | <${linkOf(name, p)}> |`;
}
const table = (places) => ["| Package | Version | Licence | Link |", "|---|---|---|---|",
  ...[...new Set([...places].map(row))].sort((a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : 1))].join("\n");
const named = (names) => [...new Set(names)].sort().map((n) => `\`${n}\``).join(", ");

const app = closure(Object.keys(own.dependencies)), build = closure(Object.keys(own.devDependencies)).difference(app);
const list = `### In the app

${table(app)}

### Only used to build and check it

${table(build)}

### How sure this list is

Each licence above is the one the package names in its own \`package.json\`.
${unread.length ? `\nThese are parts made for Linux, which were not installed on the computer that wrote this list. For them it is what
\`package-lock.json\` says: ${named(unread)}.\n` : ""}${paperless.length ? `\nThese name a licence but bring no file with its text: ${named(paperless)}.\n` : ""}`;

const BEGIN = "<!-- npm: written by tools/notices.mjs, do not edit by hand -->", END = "<!-- npm: end -->";
const text = readFileSync(paper, "utf8"), [from, to] = [text.indexOf(BEGIN), text.indexOf(END)];
if (from < 0 || to < from) throw new Error("THIRD-PARTY.md has lost the two marks the list goes between");
writeFileSync(paper, `${text.slice(0, from)}${BEGIN}\n\n${list}\n${text.slice(to)}`);
console.log(`${app.size} packages in the app, ${build.size} only to build it`);
