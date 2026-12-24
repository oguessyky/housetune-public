// Run by itself, as `node listen.ts <file>`, so that learning a song never holds up the server.
import { spawn } from "node:child_process";
import { Listener, pack } from "./rhythm.ts";

const RATE = 22050, ear = new Listener(RATE);
const run = spawn("ffmpeg", ["-nostdin", "-v", "error", "-threads", "1", "-t", "14400", "-i", `file:${process.argv[2]}`, "-map", "0:a:0", "-vn",
  "-ac", "2", "-ar", String(RATE), "-f", "f32le", "-"], { stdio: ["ignore", "pipe", "inherit"] });
let rest = Buffer.alloc(0);
run.stdout.on("data", (chunk: Buffer) => {
  const all = rest.length ? Buffer.concat([rest, chunk]) : chunk, count = Math.floor(all.length / 8);
  const left = new Float32Array(count), right = new Float32Array(count);
  for (let i = 0; i < count; i++) { left[i] = all.readFloatLE(i * 8); right[i] = all.readFloatLE(i * 8 + 4); }
  rest = Buffer.from(all.subarray(count * 8));
  ear.push(left, right);
});
run.on("error", (e) => { console.error(e.message); process.exitCode = 1; });
run.on("close", (code) => { if (code) process.exitCode = code; else process.stdout.write(pack(ear.finish())); });
