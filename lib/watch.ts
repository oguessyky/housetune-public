// Run by itself, as `node watch.ts <file>`, so that studying a video never holds up the server.
import { execFileSync, spawn } from "node:child_process";
import { LOOK, cellsOf, pack } from "./scene.ts";

const RATE = 2, file = `file:${process.argv[2]}`, { width, height } = LOOK, size = width * height * 3;
// as it is shown: a phone turns its videos by a note in the file, and some have dots that are not square
const [{ width: w, height: h, sample_aspect_ratio: dot, side_data_list: notes }] = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,sample_aspect_ratio:stream_side_data=rotation", "-of", "json", file], { encoding: "utf8" })).streams;
const [wide, high] = /^[1-9]\d*:[1-9]\d*$/.test(dot ?? "") ? dot.split(":").map(Number) : [1, 1], turned = (notes ?? []).some((n: { rotation?: number }) => Math.abs(n.rotation ?? 0) % 180 === 90), as = (w * wide) / (h * high);
const run = spawn("ffmpeg", ["-nostdin", "-v", "error", "-threads", "2", "-t", "14400", "-i", file, "-map", "0:v:0", "-an",
  "-vf", `fps=${RATE},scale=${width}:${height}:flags=area,format=rgb24`, "-f", "rawvideo", "-"], { stdio: ["ignore", "pipe", "inherit"] });
const found: Uint8Array[] = [];
let rest = Buffer.alloc(0);
run.stdout.on("data", (chunk: Buffer) => {
  let all = rest.length ? Buffer.concat([rest, chunk]) : chunk;
  for (; all.length >= size; all = all.subarray(size)) found.push(cellsOf({ data: all.subarray(0, size), width, height }));
  rest = Buffer.from(all);
});
run.on("error", (e) => { console.error(e.message); process.exitCode = 1; });
run.on("close", (code) => { if (code || !found.length) process.exitCode = code || 1; else process.stdout.write(pack({ cells: Buffer.concat(found), frames: found.length, rate: RATE, shape: turned ? 1 / as : as })); });
