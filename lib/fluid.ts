import type { Sound } from "./follow.ts";
import { COLD, MOST_INK, lookOf, wander, type Hues, type Tone } from "./theme.ts";

// Three wide pools of colour in slow water. Each pool has a source that drifts and feeds it, and
// each listens to its own part of the music: one to the bass and drum, one to the middle, one to the high
// sounds. On a beat all the colour there is deepens and widens and the water moves on, most on the first
// beat of a bar, then sinks back. Nothing is thrown and
// nothing is made to spin: that is what made the first version messy.

const VERTEX = `#version 300 es
out vec2 uv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;
const HEAD = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 result;
uniform vec2 texel;
`;
const SIDES = `
  float L = texture(field, uv - vec2(texel.x, 0.0)).SIDE_X;
  float R = texture(field, uv + vec2(texel.x, 0.0)).SIDE_X;
  float B = texture(field, uv - vec2(0.0, texel.y)).SIDE_Y;
  float T = texture(field, uv + vec2(0.0, texel.y)).SIDE_Y;
`;
const sides = (x: string, y: string) => SIDES.replaceAll("SIDE_X", x).replaceAll("SIDE_Y", y);

const PROGRAMS = {
  carry: `uniform sampler2D flow, field; uniform float dt, fade;
    void main() {
      vec2 from = uv - dt * texture(flow, uv).xy * texel;
      result = texture(field, from) / (1.0 + fade * dt);
    }`,
  // the ink field holds how much there is of each pool, not a colour, so pools blend and never muddy
  drop: `uniform sampler2D field; uniform vec2 at; uniform vec3 amount; uniform float size, aspect;
    void main() {
      vec2 d = uv - at; d.x *= aspect;
      result = vec4(texture(field, uv).rgb + exp(-dot(d, d) / size) * amount, 1.0);
    }`,
  spread: `uniform sampler2D field;
    void main() {${sides("x", "y")}
      vec2 C = texture(field, uv).xy;
      if (uv.x < texel.x) L = -C.x; if (uv.x > 1.0 - texel.x) R = -C.x;
      if (uv.y < texel.y) B = -C.y; if (uv.y > 1.0 - texel.y) T = -C.y;
      result = vec4(0.5 * (R - L + T - B), 0.0, 0.0, 1.0);
    }`,
  press: `uniform sampler2D field, spread;
    void main() {${sides("x", "x")} result = vec4((L + R + B + T - texture(spread, uv).x) * 0.25, 0.0, 0.0, 1.0); }`,
  settle: `uniform sampler2D field, flow;
    void main() {${sides("x", "x")} result = vec4(texture(flow, uv).xy - 0.5 * vec2(R - L, T - B), 0.0, 1.0); }`,
  show: `uniform sampler2D field; uniform vec3 ground, first, second, third; uniform float most, pulse; uniform vec3 swell;
    void main() {
      vec2 at = 0.5 + (uv - 0.5) * (1.0 - 0.1 * pulse);
      // at rest a pool is thin, so there is room for its own part of the music to fill it
      vec3 ink = max(texture(field, at).rgb, 0.0) * (0.17 + vec3(1.5, 1.35, 1.0) * swell);
      float all = ink.r + ink.g + ink.b;
      vec3 colour = (ink.r * first + ink.g * second + ink.b * third) / max(all, 0.0001);
      float cover = most * (1.0 - exp(-all * (0.9 + 0.9 * pulse)));
      float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
      result = vec4(mix(ground, colour, cover) + grain / 180.0, 1.0);
    }`,
} as const;

type Name = keyof typeof PROGRAMS;
type Field = { texture: WebGLTexture; frame: WebGLFramebuffer; width: number; height: number };
type Pair = { read: Field; write: Field };
type Value = number | number[] | WebGLTexture;

export class Fluid {
  private gl: WebGL2RenderingContext;
  private programs = {} as Record<Name, { program: WebGLProgram; at: Map<string, WebGLUniformLocation | null> }>;
  private fields: Field[] = [];
  private flow!: Pair; private ink!: Pair; private pressure!: Pair; private spread!: Field;
  private hues: Hues; private dark: number; private tone: Tone = COLD;
  private aim: { hues: Hues; dark: number };
  private clock = Math.random() * 60;
  private swell = [0, 0, 0]; private shown = [0, 0, 0];      // the second follows the first, as pulse follows hit
  private drift = 0; private drifting = 0;      // where the colours are, and where they are going
  private hit = 0;           // the last beat, sinking
  private pulse = 0;         // follows it, so a beat swells and never flashes
  private canvas: HTMLCanvasElement;
  light: boolean;

  /** Throws when this device cannot draw it; the page then keeps its still background. */
  constructor(canvas: HTMLCanvasElement, light: boolean, hues: Hues, dark: boolean) {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, powerPreference: "low-power" });
    if (!gl || !(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float")))
      throw new Error("The fluid effect is not supported here.");
    this.canvas = canvas; this.gl = gl; this.light = light;
    this.hues = hues; this.dark = Number(dark);
    this.aim = { hues, dark: this.dark };
    const vertex = this.shader(gl.VERTEX_SHADER, VERTEX);
    for (const name of Object.keys(PROGRAMS) as Name[]) {
      const program = gl.createProgram()!;
      const fragment = this.shader(gl.FRAGMENT_SHADER, HEAD + PROGRAMS[name]);
      gl.attachShader(program, vertex); gl.attachShader(program, fragment);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? name);
      gl.deleteShader(fragment);
      this.programs[name] = { program, at: new Map() };
    }
    gl.deleteShader(vertex);
    gl.bindVertexArray(gl.createVertexArray());
    this.setLight(light);
  }

  setLight(light: boolean) {
    this.light = light;
    this.free();
    const [flow, ink] = light ? [48, 128] : [96, 256];
    this.flow = this.pair(flow); this.pressure = this.pair(flow); this.spread = this.field(flow);
    this.ink = this.pair(ink);
    for (let i = 0; i < 3; i++) this.feed(i, this.source(i, this.clock), 0.9, 0.09);
  }

  /** The colours to move to; the change is slow, so a new song or theme does not flash. */
  setLook(hues: Hues, dark: boolean, tone: Tone = COLD) { this.aim = { hues, dark: Number(dark) }; this.tone = tone; }

  resize(width: number, height: number) {
    const scale = Math.min(1, 1200 / Math.max(width, height, 1));   // it is soft: more pixels show nothing
    this.canvas.width = Math.max(1, Math.round(width * scale));
    this.canvas.height = Math.max(1, Math.round(height * scale));
  }

  frame(dt: number, sound: Sound) {
    const loud = (sound.levels[0] + sound.levels[1] + sound.levels[2]) / 3;
    this.clock += dt * (0.45 + 0.7 * loud + 2.4 * this.pulse);
    if (sound.beat) {
      this.hit = Math.max(this.hit, (0.25 + 0.75 * sound.strength) * (sound.bar ? 1 : 0.72));
    }
    this.swell = this.swell.map((s, i) => Math.max(s, sound.hits[i]));
    if (sound.part) this.drifting += 14;                      // another part of the song, other colours
    this.drifting += dt;
    this.drift += (this.drifting - this.drift) * (1 - Math.exp(-dt * 1.4));
    this.shown = this.shown.map((s, i) => s + (this.swell[i] - s) * (1 - Math.exp(-dt * 20)));
    this.pulse += (this.hit - this.pulse) * (1 - Math.exp(-dt * 28));
    this.hit *= Math.exp(-dt * 5);
    const slowly = 1 - Math.exp(-dt * 1.1);
    this.hues = this.hues.map((h, i) => h + (this.aim.hues[i] - h) * slowly) as Hues;
    this.dark += (this.aim.dark - this.dark) * (1 - Math.exp(-dt * 4));

    const { flow, pressure } = this, aspect = this.canvas.width / this.canvas.height;
    for (let i = 0; i < 3; i++) {
      const at = this.source(i, this.clock), soon = this.source(i, this.clock + 0.05);
      const push = (21000 + 15000 * this.swell[i]) * dt;
      this.draw("drop", flow.write, { field: flow.read.texture, at, size: 0.022, aspect,
        amount: [(soon[0] - at[0]) * push, (soon[1] - at[1]) * push, 0] });
      swap(flow);
      this.feed(i, at, (0.3 + 0.75 * sound.levels[i] + [8.5, 8, 9][i] * this.swell[i]) * dt, [0.032, 0.026, 0.017][i] + [0.026, 0.022, 0.016][i] * this.swell[i]);
      this.swell[i] *= Math.exp(-dt * [5.5, 7, 10][i]);      // a cymbal is gone sooner than a drum
    }
    this.draw("spread", this.spread, { field: flow.read.texture });
    for (let i = 0; i < (this.light ? 8 : 16); i++) {
      this.draw("press", pressure.write, { field: pressure.read.texture, spread: this.spread.texture }); swap(pressure);
    }
    this.draw("settle", flow.write, { field: pressure.read.texture, flow: flow.read.texture }); swap(flow);
    this.draw("carry", flow.write, { field: flow.read.texture, flow: flow.read.texture, dt, fade: 0.55 }, flow.read); swap(flow);
    this.draw("carry", this.ink.write, { field: this.ink.read.texture, flow: flow.read.texture, dt, fade: 0.5 }, flow.read);
    swap(this.ink);
    this.draw("show", null, { field: this.ink.read.texture, most: MOST_INK, pulse: this.pulse, swell: this.shown,
      ...lookOf(wander(this.hues, this.drift, this.tone), this.dark, this.tone) });
  }

  /** Where a source is: a slow, wide loop of its own that never quite repeats with the others. */
  private source(i: number, time: number): [number, number] {
    const t = time * 0.24, turn = i * 2.094;
    return [0.5 + 0.36 * Math.sin(t * (1 + i * 0.21) + turn), 0.5 + 0.29 * Math.cos(t * (1.24 - i * 0.17) + turn * 1.7)];
  }

  private feed(i: number, at: [number, number], amount: number, size: number) {
    this.draw("drop", this.ink.write, { field: this.ink.read.texture, at, size, aspect: this.canvas.width / this.canvas.height,
      amount: [0, 1, 2].map((n) => (n === i ? amount : 0)) });
    swap(this.ink);
  }

  private draw(name: Name, to: Field | null, values: Record<string, Value>, grid?: Field) {
    const { gl } = this, { program, at } = this.programs[name];
    const locate = (key: string) => {
      if (!at.has(key)) at.set(key, gl.getUniformLocation(program, key));
      return at.get(key)!;
    };
    gl.useProgram(program);
    gl.bindFramebuffer(gl.FRAMEBUFFER, to?.frame ?? null);
    gl.viewport(0, 0, to?.width ?? this.canvas.width, to?.height ?? this.canvas.height);
    const step = grid ?? to;
    if (step) gl.uniform2f(locate("texel"), 1 / step.width, 1 / step.height);
    let unit = 0;
    for (const [key, value] of Object.entries(values)) {
      if (typeof value === "number") gl.uniform1f(locate(key), value);
      else if (Array.isArray(value)) value.length === 2 ? gl.uniform2fv(locate(key), value) : gl.uniform3fv(locate(key), value);
      else {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, value);
        gl.uniform1i(locate(key), unit++);
      }
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private pair(size: number): Pair { return { read: this.field(size), write: this.field(size) }; }

  private field(size: number): Field {
    const { gl } = this, texture = gl.createTexture()!, frame = gl.createFramebuffer()!;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, size, size, 0, gl.RGBA, gl.HALF_FLOAT, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
      throw new Error("The fluid effect is not supported here.");
    gl.viewport(0, 0, size, size);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const made = { texture, frame, width: size, height: size };
    this.fields.push(made);
    return made;
  }

  private shader(kind: number, source: string): WebGLShader {
    const { gl } = this, shader = gl.createShader(kind)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? "shader");
    return shader;
  }

  private free() {
    for (const f of this.fields) { this.gl.deleteTexture(f.texture); this.gl.deleteFramebuffer(f.frame); }
    this.fields = [];
  }

  dispose() {
    this.free();
    for (const { program } of Object.values(this.programs)) this.gl.deleteProgram(program);
  }
}

function swap(pair: Pair) { [pair.read, pair.write] = [pair.write, pair.read]; }
