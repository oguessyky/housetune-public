// The help site: `node site/build.mjs [folder]` writes it as plain pages, into site/out when no folder is named. It needs nothing from npm.
// .github/workflows/pages.yml puts it on GitHub Pages from the public repository. Its words are in site/pages, and what is said elsewhere
// already is taken from there: the guide for the NAS (docs/nas.md), the file to paste, the list of versions, and the licence papers.
// The words link to files as they are in this repository, so they can be read there as well. Every link inside the site is relative, so it also
// works from a folder on this computer.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { drawings } from "../lib/adrift.ts";

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, ".."), out = path.resolve(process.argv[2] ?? path.join(here, "out"));
const HOME = "https://oguessyky.github.io/housetune-public/", CODE = "https://github.com/oguessyky/housetune-public";
const read = (...at) => readFileSync(path.join(root, ...at), "utf8").replaceAll("\r\n", "\n");
const releases = JSON.parse(read("releases.json")), version = releases[0].version;
const zip = (kind) => `${CODE}/releases/download/v${version}/housetune-${version}-${kind}.zip`;

/** A page of site/pages: a few `name: value` lines, an empty one, and its words. */
function own(slug) {
  const text = read("site", "pages", `${slug}.md`), end = text.indexOf("\n\n");
  return { slug, ...Object.fromEntries(text.slice(0, end).split("\n").map((l) => [l.slice(0, l.indexOf(":")), l.slice(l.indexOf(":") + 1).trim()])), text: text.slice(end) };
}
/** One of the project's own papers: its first heading is the page's. */
const paper = (slug, file, more) => ({ slug, ...more, text: read(...file.split("/")).replace(/^# .*\n/, "") });
const said = (v) => [["On the NAS", v.server], ["The helper", v.helper]].map(([side, list]) => `**${side}**\n\n${list.length ? list.map((l) => `- ${l}`).join("\n") : "Nothing changed."}`).join("\n\n");

const GROUPS = [["Set up", [
  paper("nas", "docs/nas.md", { title: "Housetune on a NAS", nav: "On a NAS", about: "Paste one file, fill in two lines", description: "Set up Housetune on a NAS in about 20 minutes, step by step and with pictures: paste one file into the Docker app and fill in two lines." }),
  own("helper")]], ["Use", [own("start"), own("sing"), own("invite")]], ["Help", [own("troubleshooting"),
  { slug: "versions", title: "What is new", nav: "What is new", about: "What each version changed", description: "Every version of Housetune and what it changed, on the NAS and in the helper that a PC or Mac can run.",
    text: `To update, press **Update** in the Docker app of your NAS. What you have stays.\n\n${releases.map((v) => `## ${v.version}\n\n${v.date}\n\n${said(v)}`).join("\n\n")}` },
  paper("privacy", "PRIVACY.md", { title: "What Housetune keeps and sends", nav: "Privacy", about: "What is stored, and what leaves your home", description: "What Housetune stores and where, what it asks on the internet, and what Tailscale can see. Nothing is sent to whoever made it." })]]];
const PAPERS = [
  { slug: "licence", title: "The licence", nav: "Licence", description: "Housetune is for personal, non-commercial use only. What you may do with it, what you may not do, and what you download with it.",
    text: read("LICENSE").replace(/^Housetune licence.*\n/, "").replace(/^(\d+)\. (.+)$/gm, "## $1. $2") },
  paper("made-with", "THIRD-PARTY.md", { title: "What Housetune is made with", nav: "Made with", description: "The software, fonts and AI models by other people that Housetune is built from, each with its licence and where its source is." })];
const pages = [...GROUPS.flatMap(([, list]) => list), ...PAPERS];

// ---- words into pages
const safe = (t) => t.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const anchor = (t) => t.replace(/[*`]/g, "").trim().toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, "").replace(/\s+/g, "-");
const PLACES = { LICENSE: "licence", "THIRD-PARTY.md": "made-with", "PRIVACY.md": "privacy", "docs/nas.md": "nas" };
function leads(to, up) {
  if (/^(https?:|#)/.test(to)) return to;
  const [at, part] = to.replace(/^(\.\.\/)+/, "").split("#"), slug = PLACES[at] ?? (pages.find((p) => p.slug === at.replace(/\.md$/, ""))?.slug ?? null), hash = part ? `#${part}` : "";
  return slug ? `${up}${slug}/${hash}` : `${CODE}/blob/main/${at}${hash}`;
}
function sizeOf(file) {
  const data = readFileSync(file);
  if (file.endsWith(".svg")) return /viewBox="0 0 (\d+) (\d+)"/.exec(data.toString("latin1")).slice(1).map(Number);
  const kind = data.toString("latin1", 12, 16);                                  // a WebP says its size in one of three ways
  if (kind === "VP8X") return [data.readUIntLE(24, 3) + 1, data.readUIntLE(27, 3) + 1];
  if (kind === "VP8L") { const b = data.readUInt32LE(21); return [(b & 0x3fff) + 1, ((b >> 14) & 0x3fff) + 1]; }
  return [data.readUInt16LE(26) & 0x3fff, data.readUInt16LE(28) & 0x3fff];
}
const fileOf = (name) => (name.startsWith("nas/") ? path.join(root, "docs", name) : path.join(here, "assets", name));
function picture(name, alt, up, more = 'loading="lazy"') {
  const [w, h] = sizeOf(fileOf(name)), at = name.startsWith("nas/") ? `pictures/${path.basename(name)}` : name;
  return `<img src="${up}${at}" alt="${safe(alt)}" width="${w}" height="${h}" ${more}>`;
}
function inline(text, up) {
  return text.split(/(`[^`]+`)/).map((part) => part.startsWith("`") && part.length > 1 ? `<code>${safe(part.slice(1, -1))}</code>`
    : safe(part).replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, words, to) => `<a href="${leads(to, up)}">${words}</a>`)
      .replace(/&lt;(https?:\/\/.+?)&gt;/g, '<a href="$1">$1</a>').replace(/(^|\s)(https:\/\/[^\s<]+[^\s<.,])/g, '$1<a href="$2">$2</a>')
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")).join("");
}
/** A drawing of docs/nas stands in the page itself, so that it takes the colours of the theme. Pressed, it opens alone and as large as the screen. */
const TONES = { "#eef3f6": "sheet", "#fbfdfe": "card", "#c3ced6": "edge", "#5b6b78": "soft", "#22303c": "ink", "#d5e9f0": "tint", "#14708f": "lamp" };
function drawn(name, alt, up) {
  const file = path.basename(name), tip = `tip-${path.basename(name, ".svg")}`;
  const svg = read("docs", name).trim().replace(/<title>.*?<\/title>|<style>.*?<\/style>|<\?xml.*?\?>/gs, "").replace(/ xmlns="[^"]*"/, "").replace(/aria-label="[^"]*"/, `aria-label="${safe(alt)}"`)
    .replaceAll('id="a"', `id="${tip}"`).replaceAll("url(#a)", `url(#${tip})`)
    .replace(/#[0-9a-f]{6}\b/g, (c) => { if (!TONES[c]) throw new Error(`${file} has the colour ${c}, which no theme knows`); return `var(--${TONES[c]})`; });
  return `<a class="drawn" href="${up}pictures/${file}">${svg}</a>`;
}
const button = (kind) => `<p class="get"><a class="button" href="${zip(kind)}">Download ${kind === "nas" ? "the file for the NAS" : "the helper"}</a> <span>Version ${version}, a small zip</span></p>`;
const YOURS = /(tskey-auth-)?PUT-YOURS-HERE(\.ts\.net)?/;
/** The file to paste: each line has its number, and what to change is marked. The numbers are drawn by the style sheet, so they are never copied. */
function rows(text) {
  const lines = text.split("\n");
  return lines.map((line, i) => {
    const at = line.search(/(^|\s)#/), said = at < 0 ? line : line.slice(0, at), note = at < 0 ? "" : line.slice(at);
    const code = safe(said).replace(/^(\s*(?:- )?)([\w&;.-]+)(?=:(\s|$))/, '$1<span class="key">$2</span>').replace(YOURS, '<span class="yours">$&</span>');
    return `<span class="row${YOURS.test(said) ? ` mine" id="line-${i + 1}` : ""}">${code}${note && `<span class="note">${safe(note)}</span>`}${i < lines.length - 1 ? "\n" : ""}</span>`;
  }).join("");
}
function toPaste() {
  const file = read("deploy/server/docker-compose.yaml").trim(), lines = file.split("\n"), at = (name) => lines.findIndex((l) => l.trim().startsWith(name) && YOURS.test(l)) + 1;
  const [key, net] = [at("auth-key:"), at("tailnet:")]; if (!key || !net) throw new Error("the file to paste has no two lines to fill in any more");
  return `<div class="paste"><div><b>docker-compose.yaml</b><small>Version ${version}</small><a href="${zip("nas")}">Download</a><button type="button" data-copy="file">Copy</button></div>
<p>Two places to change: <a href="#line-${key}">line ${key}, your key</a> and <a href="#line-${net}">line ${net}, the name of your tailnet</a></p>
<pre id="file" tabindex="0">${rows(file)}</pre></div>`;
}

function words(text, up) {
  const done = [], heads = [], lines = text.replace(/<!-- dev-only -->[\s\S]*?<!-- \/dev-only -->\n?/g, "").replace("<!-- the file to paste -->", "{{file}}").replace(/<!--[\s\S]*?-->/g, "").split("\n");
  let open = false;
  const cells = (l) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => inline(c.trim(), up));
  for (let i = 0; i < lines.length;) {
    const line = lines[i], head = /^(##+) (.+)$/.exec(line), image = /^!\[([^\]]*)\]\(([^)]+)\)$/.exec(line), item = /^(-|\d+\.) /.exec(line), tool = /^\{\{download (\w+)\}\}$/.exec(line);
    if (!line.trim()) { i++; continue; }
    if (line === "{{file}}") { done.push(toPaste()); i++; continue; }
    if (tool) { done.push(button(tool[1])); i++; continue; }
    if (head) {
      const deep = head[1].length, id = anchor(head[2]), step = deep === 2 && /^(\d+)\. (.+)$/.exec(head[2]);
      if (deep === 2) { heads.push([id, step ? step[2] : head[2], step?.[1]]); done.push(`${open ? "</section>\n" : ""}<section${step ? ' class="step"' : ""}>`); open = true; }
      done.push(step ? `<h2 id="${id}"><span class="badge">${step[1]}</span> ${inline(step[2], up)}</h2>` : `<h${deep} id="${id}">${inline(head[2], up)}</h${deep}>`); i++; continue;
    }
    if (image?.[2].startsWith("nas/")) { done.push(drawn(image[2], image[1], up)); i++; continue; }
    if (image) { done.push(`<p class="picture">${picture(image[2].replace("../assets/", ""), image[1], up)}</p>`); i++; continue; }
    if (line.startsWith("|")) {
      const rows = []; while (lines[i]?.startsWith("|")) rows.push(cells(lines[i++]));
      done.push(`<div class="table" tabindex="0"><table><thead><tr>${rows[0].map((c) => `<th>${c}</th>`).join("")}</tr></thead><tbody>${rows.slice(2).map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`); continue;
    }
    if (item) {
      const kind = item[1] === "-" ? "ul" : "ol", list = [], starts = kind === "ul" ? /^- / : /^\d+\. /;
      while (lines[i]?.trim() && (starts.test(lines[i]) || /^\s+/.test(lines[i]) || !/^(#|\||!\[)/.test(lines[i]))) { if (starts.test(lines[i])) list.push(lines[i].replace(starts, "")); else list[list.length - 1] += ` ${lines[i].trim()}`; i++; }
      done.push(`<${kind}>${list.map((l) => `<li>${inline(l, up)}</li>`).join("")}</${kind}>`); continue;
    }
    const some = []; while (lines[i]?.trim() && !/^(#|\||!\[|- |\d+\. )/.test(lines[i])) some.push(lines[i++].trim());
    if (!some.length) some.push(lines[i++].trim());
    done.push(`<p>${inline(some.join(" "), up)}</p>`);
  }
  if (open) done.push("</section>");
  return { html: done.join("\n"), heads };
}

// ---- what every page has around it
const link = (p, up, now) => `<a href="${up}${p.slug}/"${p.slug === now ? ' aria-current="page"' : ""}><b>${safe(p.nav ?? p.title)}</b>${p.about ? `<small>${safe(p.about)}</small>` : ""}</a>`;
function around({ slug, title, description, body, kind = "", up = slug ? "../" : "./", lost = false }) {
  const at = HOME + (slug ? `${slug}/` : ""), whole = slug ? `${title} · Housetune` : title;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self'; style-src 'self'; font-src 'self'; script-src 'self'; base-uri 'none'; form-action 'none'">
<title>${safe(whole)}</title>
<meta name="description" content="${safe(description)}">
${lost ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${at}">`}
<meta property="og:type" content="website">
<meta property="og:site_name" content="Housetune">
<meta property="og:url" content="${at}">
<meta property="og:title" content="${safe(title)}">
<meta property="og:description" content="${safe(description)}">
<meta property="og:image" content="${HOME}pictures/share.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Housetune, playing a song with its lyrics">
<meta name="twitter:card" content="summary_large_image">
<meta name="author" content="oguessyky">
<meta name="color-scheme" content="light dark">
<link rel="icon" href="${up}icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${up}site.css">
<script src="${up}wear.js"></script>
<script src="${up}site.js" defer></script>
</head>
<body${kind && ` class="${kind}"`}>
<div class="sky" aria-hidden="true"><i></i><i></i></div>
<a class="skip" href="#words">To the page</a>
<header>
<a class="brand" href="${up}">Housetune</a>
<nav aria-label="Pages">${GROUPS.map(([name, list]) => `<details name="group"${""}><summary${list.some((p) => p.slug === slug) ? ' class="here"' : ""}>${name}</summary><div>${list.map((p) => link(p, up, slug)).join("")}</div></details>`).join("")}</nav>
${kind === "home" ? "" : `<details name="group" class="themes"><summary>Theme</summary><div>${picker("What these pages wear. It is remembered on this device.", up, 'loading="lazy"')}</div></details>`}
<a class="code" href="${CODE}">GitHub</a>
</header>
<main id="words">
${body}
</main>
<footer>
<p><b>Copyright 2026 oguessyky.</b> Housetune is for personal, non-commercial use only. What you download with it belongs to the people who made it.</p>
<p>${PAPERS.map((p) => `<a href="${up}${p.slug}/"${p.slug === slug ? ' aria-current="page"' : ""}>${safe(p.nav)}</a>`).join("")}<a href="${CODE}/issues">Ask on GitHub</a></p>
</footer>
</body>
</html>
`;
}

function one(p) {
  const up = "../"; let { html, heads } = words(p.text, up);
  if (p.slug === "nas" && !html.includes('id="file"')) throw new Error("docs/nas.md does not say any more where the file to paste stands");
  const lead = /^<p>.*<\/p>/.exec(html)?.[0] ?? "";       // what a page says first stands large under its name
  html = html.slice(lead.length);
  const all = pages.filter((q) => !PAPERS.includes(q)), after = all[all.indexOf(p) + 1];
  return around({ ...p, body: `<div class="head"><h1>${lit(p.title)}</h1>
${lead}</div>
<div class="page">${heads.length > 1 ? `<aside><h2>${heads.some(([, , step]) => step) ? "The steps" : "On this page"}</h2><ol>${heads.map(([id, name, step]) => `<li><a href="#${id}">${step ? `<span class="badge">${step}</span>` : ""}<span>${inline(name, up).replace(/<\/?a\b[^>]*>/g, "")}</span></a></li>`).join("")}</ol></aside>` : ""}
<article>
${html}
${all.includes(p) && after ? `<p class="onward"><a href="${up}${after.slug}/"><small>Next</small>${safe(after.title)}</a></p>` : ""}
</article></div>` });
}

/** Words that light up one after the other, as lyrics do. */
const lit = (text) => `<span class="line">${text.split(" ").map((w) => `<span>${safe(w)}</span>`).join(" ")}</span>`;
const LINES = ["Your own music.", "Every word on time.", "In your own house."];
/** The themes of the app (lib/theme.ts), in the order they are shown. The first one is what the page wears at first. */
const THEMES = [["ocean", "Ocean", "a beach by day"], ["starlight", "Starlight", "a night in the mountains"], ["galaxy", "Galaxy", "clouds of light over a planet"], ["neon", "Neon", "signs on a brick wall"], ["pastel", "Pastel", "cut paper and clouds"], ["classic", "Classic", "quiet and dark blue"]];
const STYLES = [["glow", "Glow", "The line being sung glows."], ["flow", "Flow", "Large lines that move up as they are sung."], ["scene", "Scene", "One line at a time, in the picture."], ["caption", "Subtitle", "At the bottom, with room for a translation."]];
const shot = (name, alt, more) => picture(`pictures/${name}.webp`, alt, "./", more);
const picker = (says, up, more = "") => `<fieldset><legend>${says}</legend>
${THEMES.map(([id, name], i) => `<input type="radio" name="theme" id="wear-${id}"${i ? "" : " checked"}>
<label for="wear-${id}">${picture(`pictures/play-${id}.webp`, "", up, more)}${name}</label>`).join("\n")}
</fieldset>`;
const home = () => around({ slug: "", title: "Housetune: your own music, with every word on time", kind: "home",
  description: "A music player you host yourself, on a NAS at home: lyrics that follow the song word by word, karaoke with the singer turned down, and parties.",
  body: `<section class="first">
<h1>${LINES.map(lit).join(" ")}</h1>
<div><p>Housetune plays the music you have, from a NAS: the small server many people keep at home. The lyrics follow the song word by word, the singer steps aside for karaoke, and what you play stays at home.</p>
<p class="get"><a class="button" href="./nas/">Set it up</a><a class="button quiet" href="#find">Find help</a></p>
<p class="small">Free for personal use. No ads.</p></div>
</section>
<section class="wear">
${picker("Six themes come with it. Pick one, and this page wears it too.", "./")}
<div class="scene">${THEMES.map(([id, name, says], i) => `<div class="worn" data-theme="${id}">${shot(`theme-${id}`, `Housetune on a computer in the theme ${name}, ${says}: a song plays, and the line being sung is lit`, i ? 'loading="lazy"' : 'fetchpriority="high"')}${shot(`theme-${id}-phone`, `The same song on a phone, in ${name}`, i ? 'loading="lazy"' : "")}</div>`).join("")}</div>
</section>
<section class="words">
<div><h2>The words arrive with the voice</h2><p>Housetune looks for the words of a song by itself, and an AI in your own house hears when each one is sung. Press a line to go to that place. How it all looks is up to you, and everybody who listens chooses for themselves.</p></div>
<ul>${STYLES.map(([id, name, says]) => `<li>${shot(`words-${id}`, `Lyrics in the style ${name}`)}<p><b>${name}</b> ${says}</p></li>`).join("")}</ul>
</section>
<section class="sing">
<h2>Turn the singer down, and sing it yourself</h2>
<div class="stage">${shot("sing", "Karaoke on a big screen: the line to sing fills with colour, and a code lets guests join")}${shot("guest-phone", "The phone of a guest, who picks the next songs")}</div>
<div class="two"><p><b>One slider for the voice.</b> Drums and bass stay whole, the words fill with colour as they are sung, and three dots count you in after a break.</p>
<p><b>On a big screen it is a party.</b> Guests point their phone at the square and pick songs. They need no account, and everybody gets a turn.</p>
<p><a href="./sing/">Lyrics, karaoke and parties</a></p></div>
</section>
<section class="pocket">
<div><h2>Your music goes out with you</h2><p>Open the same address on your phone, with Tailscale on, and your songs and playlists are there, at home and away. Hold a song to pick several, or swipe the player to go to the next one.</p><p><a href="./start/">Your first songs</a></p></div>
<div class="phones">${shot("music-phone", "The Music page on a phone, in Pastel: songs with their covers")}${shot("list-phone", "A playlist on a phone, in Starlight")}</div>
</section>
<section class="doors">
${drawn("nas/1-two-doors.svg", "The NAS has two doors: your devices reach your side, and the people you invite reach theirs", "./")}
<div><h2>Friends get a door of their own</h2><p>Send a link, and they listen on a side made for them. They cannot change anything of yours, and your side is never on the internet.</p><p><a href="./invite/">Inviting people</a></p></div>
</section>
<section class="ways">
<div><h2>About 20 minutes, and it plays</h2>
<p>You need a NAS with a Docker app and about 4 GB of memory free, such as one from UGREEN, Synology or QNAP, and <a href="https://tailscale.com">Tailscale</a>, which is free for personal use. You paste one file, and never need a command.</p>
<p class="get"><a class="button" href="./nas/">Open the guide</a><a class="button quiet" href="${zip("nas")}">Download ${version}</a></p></div>
<ol>
<li><a href="./nas/#2-a-key-for-the-two-devices">Make a key</a> on the page of Tailscale.</li>
<li><a href="./nas/#3-fill-in-two-lines">Fill in two lines</a> of one file.</li>
<li><a href="./nas/#4-make-the-project">Paste it</a> into the Docker app of the NAS.</li>
<li><a href="./nas/#5-open-your-side">Open your side</a> and choose a password.</li>
</ol>
</section>
<section class="find" id="find">
<h2>Find help</h2>
<div>${GROUPS.map(([name, list]) => `<div><h3>${name}</h3>${list.map((p) => link(p, "./")).join("")}</div>`).join("")}</div>
</section>` });

// ---- and out
if (existsSync(out) && readdirSync(out).length && !existsSync(path.join(out, ".nojekyll"))) throw new Error(`${out} holds something else`);
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
writeFileSync(path.join(out, ".nojekyll"), "");      // first, so that a build that stopped half way does not stand in the way of the next
cpSync(path.join(here, "assets"), out, { recursive: true });
cpSync(path.join(root, "app", "starlight", "sky-phone.webp"), path.join(out, "pictures", "sky.webp"));      // the night the app itself has
for (const name of readdirSync(path.join(root, "docs", "nas"))) cpSync(path.join(root, "docs", "nas", name), path.join(out, "pictures", name));
const put = (name, text) => { mkdirSync(path.dirname(path.join(out, name)), { recursive: true }); writeFileSync(path.join(out, name), text); };
put("index.html", home());
for (const p of pages) put(`${p.slug}/index.html`, one(p));
// a page that is not there may be asked for at any depth, so this one alone names whole addresses
put("404.html", around({ slug: "", title: "This page is not here · Housetune", description: "This page of the Housetune help is not here. The start page leads to everything else.", up: HOME, lost: true, kind: "home",
  body: `<section class="astray"><div class="adrift" aria-hidden="true">${drawings("lost")}</div>
<div><h1>This page is not here</h1><p>It may have moved, or the address is mistyped. The start page leads to everything else.</p>
<p class="get"><a class="button" href="${HOME}">To the start page</a><a class="button quiet" href="${HOME}#find">Find help</a></p></div>
${picker("Lost in another theme?", HOME)}</section>` })
  .replaceAll("'self'", "https://oguessyky.github.io"));
put("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${["", ...pages.map((p) => `${p.slug}/`)].map((p) => `<url><loc>${HOME}${p}</loc><lastmod>${releases[0].date}</lastmod></url>`).join("\n")}\n</urlset>\n`);
put("robots.txt", `User-agent: *\nAllow: /\nSitemap: ${HOME}sitemap.xml\n`);
console.log(`${pages.length + 1} pages in ${out}`);
