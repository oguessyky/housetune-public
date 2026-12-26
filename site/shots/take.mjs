// Takes the pictures of the app that the help site shows: `node site/shots/take.mjs`, while a test copy runs (`node tests/stack.mjs --keep`).
// It fills that copy with the made-up songs of songs.mjs, opens it in the Chrome or Edge of this computer in a profile of its own, and writes
// site/assets/pictures. It only ever talks to the test copy: never to a real Housetune, nor to the internet. Name some of them to take only those.
import { execFile, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import sharp from "sharp";
import { SONGS, lrc } from "./songs.mjs";

const run = promisify(execFile), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const APP = "http://localhost:3999", GUESTS = "http://localhost:3998", PASSWORD = "a-made-up-admin-password", MUSIC = path.join(tmpdir(), "housetune-stack-test", "music");
const OUT = path.resolve(import.meta.dirname, "..", "assets", "pictures"), only = process.argv.slice(2);
export const THEMES = [["classic", "cold", "dark"], ["ocean", "ocean", "light"], ["starlight", "starlight", "dark"], ["galaxy", "galaxy", "dark"], ["neon", "neon", "dark"], ["pastel", "pastel", "light"]];
if (!existsSync(MUSIC)) throw new Error("No test copy runs: start one with `node tests/stack.mjs --keep`");

// ---- the browser, over its own debugging line
const program = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "/usr/bin/google-chrome", "/usr/bin/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(existsSync);
if (!program) throw new Error("It needs Chrome or Edge");
const profile = await mkdtemp(path.join(tmpdir(), "housetune-shots-"));
const chrome = spawn(program, ["--headless=new", `--user-data-dir=${profile}`, "--remote-debugging-port=0", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--hide-scrollbars", "--no-first-run", "--enable-unsafe-swiftshader", "about:blank"], { stdio: "ignore" });
const port = await (async () => { for (let i = 0; i < 100; i++) { const text = await readFile(path.join(profile, "DevToolsActivePort"), "utf8").catch(() => ""); if (text) return text.split("\n")[0]; await wait(100); } throw new Error("the browser did not start"); })();
async function tab() {
  const { webSocketDebuggerUrl } = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json(), line = new WebSocket(webSocketDebuggerUrl), open = new Map();
  let last = 0;
  await new Promise((r) => line.addEventListener("open", r));
  line.addEventListener("message", ({ data }) => { const m = JSON.parse(data), to = open.get(m.id); if (to) { open.delete(m.id); if (m.error) to[1](new Error(m.error.message)); else to[0](m.result); } });
  const send = (method, params = {}) => new Promise((...to) => { open.set(++last, to); line.send(JSON.stringify({ id: last, method, params })); });
  const say = async (code) => { const { result, exceptionDetails: bad } = await send("Runtime.evaluate", { expression: `(async()=>{${code}})()`, awaitPromise: true, returnByValue: true }); if (bad) throw new Error(bad.exception?.description ?? bad.text); return result.value; };
  const until = async (code, what = code, times = 100) => { for (let i = 0; i < times; i++) { if (await say(`return !!(${code})`).catch(() => false)) return; await wait(100); } throw new Error(`never came: ${what}`); };
  return {
    send, say, until,
    size: (width, height, deviceScaleFactor, mobile = false) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor, mobile }).then(() => send("Emulation.setTouchEmulationEnabled", { enabled: mobile })),
    go: async (at) => { await send("Page.navigate", { url: at }); await wait(500); await until("document.readyState==='complete'"); await wait(700); },
    async shot(name, { clip, quality = 80, png = false } = {}) {
      const { data } = await send("Page.captureScreenshot", { format: "png", ...(clip && { clip: { scale: 1, ...clip } }) }), file = path.join(OUT, `${name}.${png ? "png" : "webp"}`), made = sharp(Buffer.from(data, "base64"));
      const { size } = await (png ? made.png({ palette: true, quality: 90 }) : made.webp({ quality, effort: 6, smartSubsample: true })).toFile(file);
      console.log(name, Math.round(size / 1024), "KB");
    },
  };
}
const wanted = (name) => !only.length || only.some((o) => name.startsWith(o));

// ---- the made-up music
const hum = ({ low, gap, seconds }) => { const loud = `(0.35+0.65*pow(sin(PI*t/${Math.round(seconds / 5)}),2))`; return `aevalsrc='${loud}*(0.55*sin(2*PI*${low}*t)*exp(-9*mod(t,${gap}))+0.12*sin(2*PI*${low * 4}*t))|${loud}*(0.55*sin(2*PI*${low}*t)*exp(-9*mod(t,${gap}))+0.12*sin(2*PI*${low * 5}*t)*exp(-3*mod(t,${gap * 2})))':s=44100:d=${seconds}`; };
async function fill(page) {
  const call = `const {token}=await(await fetch('/api/session')).json(); const call=(at,o={})=>fetch(at,{...o,headers:{authorization:'Bearer '+token}});`;
  const have = await page.say(`${call} return (await(await call('/api/songs?many=200')).json()).songs.map(s=>s.title+'/'+s.album)`);
  const learnt = () => page.until("document.querySelector('.place') && !document.querySelector('.going')", "the rhythm of every song", 900);
  if (have.length === SONGS.length && SONGS.every((s) => have.includes(`${s.title}/${s.album}`))) return learnt();
  for (const name of await readdir(MUSIC)) await rm(path.join(MUSIC, name), { recursive: true, force: true });
  await Promise.all([0, 1, 2, 3].map(async (lane) => {
    for (const s of SONGS.filter((_, i) => i % 4 === lane)) {
      const folder = path.join(MUSIC, s.artist, s.album), cover = path.join(profile, `${s.file}.jpg`); await mkdir(folder, { recursive: true });
      await sharp(Buffer.from(s.cover)).jpeg({ quality: 92 }).toFile(cover);
      if (s.words) await writeFile(path.join(folder, `${s.title}.lrc`), lrc(s.words));
      await run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", hum(s), "-i", cover, "-map", "0", "-map", "1", "-c:v", "copy", "-disposition:v", "attached_pic", "-b:a", "128k",
        "-metadata", `title=${s.title}`, "-metadata", `artist=${s.artist}`, "-metadata", `album=${s.album}`, path.join(folder, `${s.title}.mp3`)]);
    }
  }));
  // what is there already goes, and a song of ours that was taken out before is put back: a scan alone does not bring it
  const ours = `const ours=(s)=>${JSON.stringify(SONGS.map((s) => `${s.title}/${s.artist}/${s.album}`))}.includes(s.title+'/'+s.artist+'/'+s.album); const send=(at,method,body)=>call(at,{method,body:body&&JSON.stringify(body)}); const list=async()=>(await(await call('/api/songs?many=200')).json()).songs;`;
  await page.say(`${call}${ours} await send('/api/scan','POST')`);
  for (let i = 0; i < 100; i++) {
    await wait(600);
    const there = await page.say(`${call}${ours} if ((await(await call('/api/scan')).json()).running) return 0;
      const out=(await(await call('/api/removed')).json()).songs.filter(s=>${JSON.stringify(SONGS.map((s) => s.title))}.includes(s.title)); if (out.length) await send('/api/removed','POST',{ids:out.map(s=>s.id)});
      for (const s of await list()) if (!ours(s)) await send('/api/songs/'+s.id,'DELETE');
      const all=await list(); return all.every(ours) && all.length`);
    if (there === SONGS.length) { await page.go(APP); return learnt(); }
  }
  throw new Error("the made-up songs never came");
}
const press = (words, within = "document") => `[...${within}.querySelectorAll('button,a')].find(b=>(b.getAttribute('aria-label')??b.textContent).trim().startsWith(${JSON.stringify(words)})).click();`;
const dress = (page, kept) => page.say(`for (const [k,v] of Object.entries(${JSON.stringify({ background: "cover", style: "glow", lyrics: "on", karaoke: "off", volume: "0.7", sort: "artist", ...kept })})) localStorage.setItem(k,v)`);
async function enter(page) {
  await page.go(APP);
  await page.say(`const i=document.querySelector('input[type=password]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,${JSON.stringify(PASSWORD)}); i.dispatchEvent(new Event('input',{bubbles:true})); i.form.requestSubmit()`);
  await page.until("document.querySelector('.place')", "the way in");
}
/** Plays a song and stops the clock of the picture at `at` seconds. */
async function play(page, title, at) {
  await page.go(`${APP}/music`); await page.until("document.querySelector('.row .pick')", "the songs");
  // the song of the page before plays on by itself, and a press on it would pause it
  await page.say(`if (!document.querySelector('.playing-now')?.textContent.includes(${JSON.stringify(title)})) [...document.querySelectorAll('.row .pick')].find(p=>p.textContent.includes(${JSON.stringify(title)})).click()`);
  await page.until("document.querySelector('.film')?.readyState>=1", "the sound"); await page.say(press("Now playing"));
  await page.until("document.querySelector('.lyric, .sing, .words, .scenes, .caption')", "the lyrics"); await wait(500);
  await page.say(`if (document.querySelector('.film').paused) document.querySelector('.key.play').click()`); await page.until("!document.querySelector('.film').paused && document.querySelector('.film').readyState>=3", "that it plays");
  await page.say(`document.querySelector('.film').currentTime=${at - 1.6}`);
  await page.until(`document.querySelector('.film').currentTime>=${at}`, "the line"); await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 5, y: 5 });
}

try {
  await mkdir(OUT, { recursive: true });
  const page = await tab(); await page.send("Page.enable"); await page.size(1280, 800, 1.25); await page.go(APP);
  if (await page.say("return !!document.querySelector('input[type=password]')")) await enter(page);
  await fill(page);
  const colours = {};
  for (const [name, tone, theme] of THEMES) {
    if (!wanted(`theme-${name}`)) continue;
    await dress(page, { tone, theme }); await page.size(1280, 800, 1.25); await play(page, "Paper Boats", 38.6); await page.shot(`theme-${name}`);
    colours[name] = await page.say("const s=getComputedStyle(document.querySelector('.house')); return Object.fromEntries(['floor','wall','rail','lamp','ink','soft'].map(k=>[k,s.getPropertyValue('--'+k).trim()]).concat([['hue',s.getPropertyValue('--hue')]]))");
    const at = await page.say("const r=document.querySelector('.key.play').getBoundingClientRect(); return {x:r.x,y:r.y,width:r.width,height:r.height}");
    await page.size(1280, 800, 3); await wait(300); await page.shot(`play-${name}`, { clip: at });
    await page.size(390, 844, 1.6, true); await play(page, "Paper Boats", 38.6); await page.shot(`theme-${name}-phone`);
  }
  if (Object.keys(colours).length) console.log(JSON.stringify(colours, null, 1));
  for (const style of ["glow", "flow", "scene", "caption"]) if (wanted(`words-${style}`)) {
    await page.size(1280, 800, 1.25); await dress(page, { tone: "cold", theme: "dark", style }); await play(page, "Paper Boats", 38.6); await page.shot(`words-${style}`, { clip: { x: 200, y: 0, width: 1080, height: 660 } });
  }
  const token = "const {token}=await(await fetch('/api/session')).json(); const call=(at,method='GET',body)=>fetch(at,{method,body:body&&JSON.stringify(body),headers:{authorization:'Bearer '+token}}).then(r=>r.json().catch(()=>null)); const {songs}=await call('/api/songs?many=200'), id=(t)=>songs.find(s=>s.title===t).id;";
  if (wanted("sing") || wanted("guest")) {          // a party: the big screen, and the phone of someone who came
    await page.size(1440, 810, 1.25); await dress(page, { tone: "violet", theme: "dark", karaoke: "on" });
    const code = await page.say(`${token} await call('/api/party','DELETE'); return (await call('/api/party','POST')).party.code`), guest = await tab();
    await guest.send("Page.enable"); await guest.size(390, 844, 1.6, true);
    const come = async (name, picks) => {
      await guest.go(`${GUESTS}/party/${code}`);
      await guest.say(`const i=[...document.querySelectorAll('input')].find(i=>i.maxLength===40); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,${JSON.stringify(name)}); i.dispatchEvent(new Event('input',{bubbles:true})); i.form.requestSubmit()`);
      await guest.until("document.querySelector('[aria-label^=\"Pick \"]')", "the songs a guest can pick");
      for (const title of picks) { await guest.say(press(`Pick ${title}`)); await wait(700); }
    };
    await come("Ana", ["Slow Tram Home"]); await guest.send("Network.clearBrowserCookies").catch(() => {});
    await come("Bo", ["Kite Weather", "Night Ferry"]); await wait(6000); if (wanted("guest")) await guest.shot("guest-phone");
    if (await page.say("return !(await fetch('/api/session')).ok")) await enter(page);
    if (wanted("sing")) {
      await page.send("Page.bringToFront");       // a tab at the back loads no sound
      // the test copy is not on the internet, so the square to scan is drawn for a made-up address that leads nowhere
      await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `const real=window.fetch; window.fetch=async(at,o)=>{const r=await real(at,o); if (!String(at?.url??at).endsWith('/api/party')) return r; const a=await r.json(); return Response.json({...a,online:true,address:'https://housetune.example'},{status:r.status})}` });
      await page.say("sessionStorage.setItem('party','on')");
      await play(page, "Paper Boats", 38.3); await page.say(press("Full screen")); await page.until("document.querySelector('.join')", "the code"); await wait(900); await page.shot("sing");
    }
    await dress(page, {}); await page.say(`${token} await call('/api/party','DELETE')`);
  }
  if (wanted("share")) { await page.size(1200, 630, 1); await dress(page, { tone: "ocean", theme: "light" }); await play(page, "Paper Boats", 38.6); await page.shot("share", { png: true }); }      // what a shared link shows
  if (wanted("music")) { await page.size(390, 844, 1.6, true); await dress(page, { tone: "pastel", theme: "light" }); await play(page, "Paper Boats", 36); await page.say(press("Music")); await wait(900); await page.shot("music-phone"); }
  if (wanted("people")) {      // who is invited: made-up people, each with a username that is not the admin's name for them
    const guest = await tab(); await guest.send("Page.enable"); await guest.go(GUESTS);
    await page.say(`${token} const all=await call('/api/people'); for (const p of all.people) await call('/api/people/'+p.id,'DELETE'); for (const i of all.invites??[]) await call('/api/invites/'+i.id,'DELETE')`);
    for (const [note, username] of [["Kim", "paperboat"], ["Pat", "slowtram"], ["Sam", "kettle7"]]) {
      const { code } = await page.say(`${token} return await call('/api/invites','POST',{note:'${note}'})`);
      const said = await guest.say(`return (await fetch('/api/join',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({code:'${code}',name:'${username}',password:'a-made-up-password-9'})})).status`); if (said !== 200) throw new Error(`${note} could not join: ${said}`);
    }
    await page.say(`${token} await call('/api/invites','POST',{note:'Robin'})`);
    await page.size(1280, 800, 1); await dress(page, { tone: "cold", theme: "dark" }); await page.go(`${APP}/people`); await page.until("document.querySelectorAll('.someone').length>=4", "the people"); await wait(500); await page.shot("people");
  }
  if (wanted("helper")) {      // Settings, A computer that helps, with its steps open. Its key is hidden, and belongs to the test copy
    await page.size(1280, 1500, 1); await dress(page, { tone: "cold", theme: "dark" }); await page.go(`${APP}/settings`); const card = "[...document.querySelectorAll('summary')].find(b=>b.textContent.includes('A computer that helps'))";
    await page.say(`${token} for (const h of (await call('/api/helper')).helpers) await call('/api/helper','DELETE',{address:h.at})`); await page.go(`${APP}/settings`); await page.until(card, "the card");
    await page.say(`${card}.click(); await new Promise(r=>setTimeout(r,900)); ${card}.parentElement.scrollIntoView({block:'start'})`); await wait(700);
    const at = await page.say(`const r=${card}.parentElement.getBoundingClientRect(); return {x:r.x-26,y:Math.max(0,r.y),width:r.width+60,height:r.height}`); await page.shot("helper", { clip: at });
  }
  if (wanted("list")) {
    await page.size(390, 844, 1.6, true); await dress(page, { tone: "starlight", theme: "dark" });
    await page.say(`${token} for (const l of (await call('/api/playlists')).playlists??[]) await call('/api/playlists/'+l.id,'DELETE'); for (const [name,of] of [['Sunday, late',['Night Ferry','Porch Light','Moth Season','星の歌','Slow Tram Home','Paper Boats']],['For the kitchen',['Orange Peel Sunday','Kite Weather','Tin Roof','Cardboard Rocket']]]) await call('/api/playlists','POST',{name,ids:of.map(id)})`);
    await play(page, "Paper Boats", 36); await page.say(press("Playlists")); await wait(900); await page.say("[...document.querySelectorAll('.page[data-on=\"true\"] button, .page[data-on=\"true\"] a')].find(b=>b.textContent.includes('Sunday, late')).click()"); await page.until("document.querySelectorAll('.page[data-on=\"true\"] .pick').length>=6", "the songs of the playlist"); await wait(1500); await page.shot("list-phone");
  }
} finally { chrome.kill(); await wait(600); await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {}); }
