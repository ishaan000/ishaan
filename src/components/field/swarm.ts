import type { Flow } from "./flow";
import type { Call } from "@/lib/voice";
import { LAND_BITS, LAND_HEIGHT, LAND_WIDTH } from "./land";

/**
 * One group of words makes every scene of the page. Each word has a place in each shape, and the
 * scroll carries it from one shape to the next. The idea comes from github.com/ishaan000/reflow.
 * Scenes: 0 orbits, 1 voice ring, 2 page of text with a lens, 3 Earth, 4 quiet rows, 5 wide orbits.
 */
// Each orbit is one part of a voice agent, from the name outward.
const PARTS = [
  // Listen
  ["STT", "SIP trunk", "VAD", "LiveKit", "barge-in", "Twilio", "turn detection"],
  // Think
  ["LLM", "system prompt", "MCP", "Claude", "context window", "OpenAI Realtime"],
  // Talk
  ["TTS", "ElevenLabs", "sub-500ms", "voice agent", "Cartesia", "audio stream", "Retell"],
  // Do the work
  ["tool call", "WebSocket", "TypeScript", "PostgreSQL", "Python", "Docker"],
  // Test
  ["LLM judge", "Langfuse", "trace", "Hamming.ai", "regression test"],
];
// Amber marks AI and voice on the first screen.
const AMBER = ["STT", "barge-in", "LLM", "Claude", "TTS", "voice agent"];
const ORBITS = 5;
const TILT = -0.14;
const GAP = 1.7;
const QUIET = 0.15;
/** How much the scroll turns the shapes. More than this looks like noise. */
export const TURN = 0.5;

// The cool color of each scene, dark and light: night, violet, forest, aurora, night, dusk.
const SKY = [
  [0.13, 0.18, 0.44, 0.37, 0.49, 1.0],
  [0.24, 0.11, 0.46, 0.7, 0.36, 1.0],
  [0.04, 0.25, 0.29, 0.1, 0.84, 0.62],
  [0.07, 0.21, 0.45, 0.16, 0.74, 0.96],
  [0.13, 0.18, 0.44, 0.37, 0.49, 1.0],
  [0.3, 0.12, 0.38, 0.95, 0.38, 0.66],
];

const VERTEX = `
attribute vec2 place;
attribute vec4 look;
attribute float part;
uniform vec2 size;
varying vec4 v;
varying float p;
void main() {
  v = look;
  p = part;
  gl_Position = vec4(place.x / size.x * 2.0 - 1.0, 1.0 - place.y / size.y * 2.0, 0.0, 1.0);
}
`;
const FRAGMENT = `
precision highp float;
uniform sampler2D glyphs;
uniform vec3 sky[4];
varying vec4 v;
varying float p;
void main() {
  float light = v.z;
  vec3 deep = mix(sky[0], sky[2], p);
  vec3 mid = mix(sky[1], sky[3], p);
  vec3 cool = mix(mix(deep, mid, smoothstep(0.05, 0.5, light)), vec3(0.93, 0.95, 1.0), smoothstep(0.55, 0.95, light));
  gl_FragColor = vec4(mix(cool, vec3(1.0, 0.71, 0.28), v.w), texture2D(glyphs, v.xy).r * smoothstep(0.0, 0.6, light));
}
`;

/** A place in one shape: the row or ring, the position along it, and the size of the letters. */
type Slot = { row: number; along: number; zoom: number };
// The light that the voice ring throws on the night behind it. The grain hides the steps of color.
const GLOW_VERTEX = `
attribute vec2 corner;
void main() { gl_Position = vec4(corner, 0.0, 1.0); }
`;
const GLOW_FRAGMENT = `
precision highp float;
uniform vec4 ring;
uniform vec4 color;
uniform vec4 clear;
void main() {
  vec2 at = vec2(gl_FragCoord.x, ring.w - gl_FragCoord.y);
  float d = length(at - ring.xy) / ring.z;
  float body = exp(-pow((d - 0.7) / 0.34, 2.0));
  float edge = mix(at.x, at.y, clear.z);
  float free = clamp((edge - clear.x) / (clear.y - clear.x), 0.0, 1.0);
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  gl_FragColor = vec4(color.rgb, max(color.a * body * free * free * (3.0 - 2.0 * free) + grain / 160.0 * step(0.004, body), 0.0));
}
`;

type Word = { text: string; warm: number; slots: Slot[]; x: number; y: number; delay: number; depth: number };
type Row = { at: number; length: number };
/** `curve` bends a word along its ring. */
type Pose = { x: number; y: number; dx: number; dy: number; curve: number; zoom: number; light: number; warm: number };
type Box = { x: number; y: number; width: number; height: number };
export type View = {
  width: number;
  height: number;
  narrow: boolean;
  time: number;
  roll: number;
  intro: number;
  /** The scenes to blend, and how far the change is. */
  from: number;
  to: number;
  blend: number;
  /** For reduced motion: the scenes fade, and the words do not fly. */
  still: boolean;
  /** Top of the text that comes in. */
  textTop: number;
  name: Box;
  stage: { x: number; y: number; radius: number };
  letter: [number, number];
  pointer: { x: number; y: number; strength: number };
  /** The call with the voice agent. */
  call: Call;
  /** How complete the voice ring is. Its glow follows this. */
  ring: number;
};

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const step = (a: number, b: number, x: number) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};
const wrap = (x: number, length: number) => x - length * Math.floor(x / length);
const pose = (): Pose => ({ x: 0, y: 0, dx: 1, dy: 0, curve: 0, zoom: 1, light: 0, warm: 0 });
/** Spreads the middle and squeezes the edge, as on the front of a ball. From -1 to 1. */
const round = (u: number) => 0.5 * u + 0.5 * Math.sin((u * Math.PI) / 2);
const roundness = (u: number) => 0.5 + 0.785 * Math.cos((u * Math.PI) / 2);
const CORNERS = [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]];
const FLOATS = 7;

export class Swarm {
  private readonly program: WebGLProgram;
  private readonly buffer: WebGLBuffer;
  private readonly glow: WebGLProgram;
  private readonly corners: WebGLBuffer;
  private readonly land: string;
  private words: Word[] = [];
  private rows: Row[][] = [];
  private fits: ((roll: number, time: number) => void)[] = [];
  private last = { from: -1, blend: 0 };
  private data = new Float32Array(0);
  private layout = "";
  private a = pose();
  private b = pose();
  private lens = { x: 0, y: 0, radius: 1 };

  constructor(
    private readonly gl: WebGLRenderingContext,
    compile: (type: number, source: string) => WebGLShader,
  ) {
    const link = (vertex: string, fragment: string) => {
      const program = gl.createProgram()!;
      gl.attachShader(program, compile(gl.VERTEX_SHADER, vertex));
      gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragment));
      gl.linkProgram(program);
      return program;
    };
    this.program = link(VERTEX, FRAGMENT);
    this.glow = link(GLOW_VERTEX, GLOW_FRAGMENT);
    this.corners = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.corners);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    this.buffer = gl.createBuffer()!;
    this.land = atob(LAND_BITS);
  }

  private orbit(view: View, row: number): [number, number] {
    const gap = view.narrow ? 74 : Math.max(118, view.width * 0.088);
    // The orbits after the fifth are dark and close together, so their words arrive from near.
    const k = Math.min(row, ORBITS) + Math.max(row - ORBITS, 0) * 0.15;
    return [
      view.name.width * (view.narrow ? 0.66 : 0.72) + k * gap,
      view.name.height * 0.5 + (view.narrow ? 74 : 82) + k * gap * (view.narrow ? 0.84 : 0.47),
    ];
  }

  private build(view: View) {
    const { stage, letter, width, height, narrow } = view;
    const R = stage.radius;
    const heroZoom = narrow ? 0.95 : Math.min(Math.max(width / 1440, 0.85), 1.25);
    this.words = [];
    let letters = 0;
    const word = (text: string, warm: number, slot: Slot) => {
      this.words.push({ text, warm, slots: [slot], x: 0, y: 0, delay: 0, depth: 0 });
      letters += text.length + GAP;
    };
    const target = (Math.PI * R * R) / (letter[0] * letter[1] * 1.08);
    for (let row = 0; row < ORBITS || letters < target; row++) {
      const [rx] = this.orbit(view, row);
      const first = this.words.length;
      let angle = row * 1.3;
      const part = PARTS[row % PARTS.length];
      const end = angle + Math.PI * 2;
      for (let n = 0; ; n++) {
        const text = part[n % part.length];
        const span = ((text.length + (row < ORBITS ? 3.5 : GAP)) * letter[0] * 1.45 * heroZoom) / rx;
        if (angle + span > end) break;
        const warm = AMBER.includes(text) ? 1 : 0;
        word(text, warm, { row, along: angle + span / 2, zoom: heroZoom });
        angle += span;
      }
      const spare = (end - angle) / Math.max(this.words.length - first, 1);
      for (let i = first; i < this.words.length; i++) this.words[i].slots[0].along += spare * (i - first);
    }

    // Each word takes a place near its last one, so that the words do not cross the whole screen.
    // `fits[scene]` does this again when a change starts, because the shapes turn.
    const polar = (cx: number, cy: number, squash: number) => ({
      row: (w: Word) => Math.hypot(w.x - cx, (w.y - cy) * squash),
      along: (w: Word) => wrap(Math.atan2((w.y - cy) * squash, w.x - cx), Math.PI * 2),
    });
    const flat = { row: (w: Word) => w.y, along: (w: Word) => w.x };
    const shape = (
      scene: number, area: number, lead: number, order: typeof flat, make: (gap: number) => Row[],
    ) => {
      const zoom = Math.sqrt(area / (letters * letter[0] * letter[1] * lead));
      const rows = make(letter[1] * zoom * lead);
      const total = rows.reduce((sum, row) => sum + row.length, 0);
      this.rows[scene] = rows;
      this.fits[scene] = (roll, time) => {
      const sorted = [...this.words].sort((m, n) => order.row(m) - order.row(n));
      let next = 0;
      let used = 0;
      let goal = 0;
      rows.forEach((row, r) => {
        goal += (row.length / total) * letters;
        const line: Word[] = [];
        let count = 0;
        while (next < sorted.length && (r === rows.length - 1 || used + (sorted[next].text.length + GAP) / 2 < goal)) {
          const size = sorted[next].text.length + GAP;
          line.push(sorted[next++]);
          used += size;
          count += size;
        }
        line.sort((m, n) => order.along(m) - order.along(n));
        const unit = row.length / Math.max(count, 1);
        let along = 0;
        for (const w of line) {
          const size = (w.text.length + GAP) * unit;
          w.slots[scene] = { row: r, along: along + size / 2 + this.drift(scene, r, time, roll), zoom: Math.min(zoom, unit / letter[0]) };
          along += size;
        }
      });
      };
    };
    const rings = (from: number, to: number) => (gap: number) => {
      const n = Math.max(Math.round((to - from) / gap), 1);
      return Array.from({ length: n }, (_, k) => {
        const at = from + ((k + 0.5) * (to - from)) / n;
        return { at, length: at * Math.PI * 2 };
      });
    };
    const lines = (from: number, to: number, length: (y: number) => number) => (gap: number) => {
      const n = Math.max(Math.round((to - from) / gap), 1);
      return Array.from({ length: n }, (_, k) => {
        const at = from + ((k + 0.5) * (to - from)) / n;
        return { at, length: length(at) };
      });
    };
    this.fits = [];
    shape(1, Math.PI * R * R * (1.06 ** 2 - 0.42 ** 2), 1.25, polar(view.name.x, view.name.y, 1.8), rings(R * 0.42, R * 1.06));
    const wide = R * 1.12;
    const tall = R * 1.08;
    shape(2, wide * tall * 4, 1.5, flat, lines(-tall, tall, () => wide * 2));
    shape(3, Math.PI * R * R, 1.08, flat, lines(-R, R, (y) => 2 * Math.sqrt(R * R - y * y)));
    shape(4, (width + 200) * height, 2.4, flat, lines(0, height, () => width + 200));
    // The last orbits are circles here. `place` makes them wide.
    const far = Math.hypot(width, height) * 0.62;
    shape(5, Math.PI * far * far * (1 - 0.3 ** 2), 2.4, polar(width / 2, height / 2, 1.6), rings(far * 0.3, far));

    this.words.forEach((w, i) => {
      // Some words fly near the visitor, and the others fly far behind.
      w.depth = wrap(i * 0.382 + 0.2, 1) * 2 - 1;
    });
    const calm = { ...view, time: 0, roll: 0 };
    for (let scene = 1; scene < this.fits.length; scene++) this.match(scene - 1, scene, calm, 0);
    this.last = { from: -1, blend: 0 };
    this.data = new Float32Array(this.words.reduce((sum, w) => sum + w.text.length, 0) * 6 * FLOATS);
  }

  /** Gives each word the place in the next shape that is nearest to it now. */
  private match(now: number, next: number, view: View, roll: number) {
    this.words.forEach((w, i) => {
      this.place(now, w, view, this.a);
      w.x = this.a.x;
      w.y = this.a.y;
      // The change passes through the shape as a soft front. A small shuffle hides the line.
      const angle = Math.atan2(w.y - view.stage.y, w.x - view.stage.x) / (Math.PI * 2);
      w.delay = 0.75 * wrap(angle + 0.25, 1) + 0.25 * wrap(i * 0.618, 1);
    });
    this.fits[next](roll, view.time);
  }

  /** How far a row moved along itself since the start. */
  private drift(scene: number, row: number, time: number, roll: number) {
    if (scene === 1) return ((time * 0.06 + roll * 0.9) / (Math.PI * 2)) * this.rows[1][row].length;
    if (scene === 5) return ((time * 0.025 + roll * 0.5) / (Math.PI * 2)) * this.rows[5][row].length;
    const pace = 5 + 6 * wrap(row * 0.618, 1);
    return time * pace + roll * pace * 9;
  }

  /** Puts a word on an ellipse. The word leans along the curve, and it stays upright. */
  private place(scene: number, w: Word, view: View, out: Pose) {
    const slot = w.slots[scene];
    const { time, roll, stage, name, call } = view;
    out.warm = 0;
    out.dx = 1;
    out.dy = 0;
    out.curve = 0;
    out.zoom = slot.zoom;
    if (scene === 0 || scene === 5) {
      let rx: number, ry: number, angle: number;
      const last = scene === 5;
      if (last) {
        const { at, length } = this.rows[5][slot.row];
        rx = at * 1.15;
        ry = at * 0.62;
        angle = ((slot.along - this.drift(5, slot.row, time, roll)) / length) * Math.PI * 2;
      } else {
        [rx, ry] = this.orbit(view, slot.row);
        angle = slot.along - time * (0.05 - 0.005 * Math.min(slot.row, ORBITS)) - roll * 0.6;
      }
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      const near = (s + 1) / 2;
      const cos = Math.cos(TILT);
      const sin = Math.sin(TILT);
      const lean = Math.atan(((-ry / rx) * c * s) / (s * s + 0.22)) + TILT;
      out.x = (last ? view.width / 2 : name.x) + rx * c * cos - ry * s * sin;
      out.y = (last ? view.height / 2 : name.y) + rx * c * sin + ry * s * cos;
      out.dx = Math.cos(lean);
      out.dy = Math.sin(lean);
      out.zoom *= mix(0.74, last ? 1.1 : 1.4, near);
      if (last) out.light = QUIET * mix(0.5, 1.15, near);
      else out.light = slot.row < ORBITS ? mix(0.34, 1, near * near) * (1 - 0.08 * slot.row) : 0;
      out.warm = last ? 0 : w.warm;
    } else if (scene === 1) {
      const { at, length } = this.rows[1][slot.row];
      const angle = ((slot.along - this.drift(1, slot.row, time, roll)) / length) * Math.PI * 2;
      // Without a call the ring moves on its own. In a call it moves with the real sound.
      const idle = 0.3 + 0.2 * Math.sin(time * 1.3) * Math.sin(time * 0.55 + 1);
      const loud = mix(idle, 0.12 + 1.7 * call.loud, call.on);
      const voice = 0.6 * Math.sin(angle * 5 + time * 1.1) + 0.4 * Math.sin(angle * 3 - time * 1.5);
      const r = at * (1 + 0.075 * voice * loud);
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      // At the two sides, a word turns over like a card, so that it is always upright.
      const turn = -s / Math.sqrt(s * s + 0.003);
      out.x = stage.x + r * c;
      out.y = stage.y + r * s;
      out.dx = -s * turn;
      out.dy = c * turn;
      out.curve = turn / r;
      // The voice leaves the center in rings.
      const wave = 0.5 + 0.5 * Math.sin(slot.row * 0.95 - time * 1.7 + voice * 1.3);
      out.light = 0.16 + 0.84 * wave * wave * mix(0.65, 1, Math.min(loud, 1.2)) * (1 - (0.35 * slot.row) / this.rows[1].length);
      out.warm = mix(slot.row < 3 ? 1 : 0, call.visitor, call.on);
    } else {
      const { at, length } = this.rows[scene][slot.row];
      const along = wrap(slot.along - this.drift(scene, slot.row, time, roll), length);
      const edge = step(0, 26, Math.min(along, length - along));
      if (scene === 4) {
        out.x = along - 100;
        out.y = at;
        const patch = Math.sin(out.x / 210 + time * 0.12 + at / 90) * Math.sin(at / 130 - time * 0.09);
        out.light = QUIET * edge * mix(0.25, 1, step(-0.4, 0.8, patch));
      } else {
        out.x = stage.x + along - length / 2;
        out.y = stage.y + at;
        out.light = edge * (scene === 2 ? 0.26 + 0.1 * Math.sin(slot.row * 2.4 + along / 90) : 1);
      }
    }
  }

  /** The light of the Earth at a point of the disc, and the warm line where day meets night. */
  private earth(x: number, y: number, view: View): [number, number] {
    const flat = x * x + y * y;
    if (flat > 1) return [0, 0];
    const z = Math.sqrt(1 - flat);
    const up = -y * 0.939 + z * 0.343;
    const deep = z * 0.939 + y * 0.343;
    const lon = Math.atan2(x, deep) + view.time * 0.12 + view.roll * 1.3 + 1.6;
    const lat = Math.asin(Math.min(Math.max(up, -1), 1));
    // The coast is soft, so that a letter does not switch on and off.
    const column = wrap(lon / (2 * Math.PI) + 0.5, 1) * LAND_WIDTH - 0.5;
    const line = (0.5 - lat / Math.PI) * LAND_HEIGHT - 0.5;
    const west = Math.floor(column);
    const north = Math.floor(line);
    const h = column - west;
    const v = line - north;
    const ground = step(0.3, 0.7, mix(
      mix(this.isLand(west, north), this.isLand(west + 1, north), h),
      mix(this.isLand(west, north + 1), this.isLand(west + 1, north + 1), h),
      v,
    ));
    const sun = Math.max((-0.5 * x - 0.45 * y + 0.75 * z) / 1.008, 0);
    const dusk = (sun - 0.22) / 0.16;
    return [mix(0.17 + 0.12 * sun, 0.4 + 0.7 * sun, ground), ground * Math.exp(-dusk * dusk)];
  }

  private isLand(column: number, line: number) {
    const i = Math.min(Math.max(line, 0), LAND_HEIGHT - 1) * LAND_WIDTH + wrap(column, LAND_WIDTH);
    return this.land.charCodeAt(i >> 3) & (128 >> i % 8) ? 1 : 0;
  }

  draw(view: View, flow: Flow) {
    const { width, height, narrow, stage, name, letter, from, to, pointer, time, roll } = view;
    const layout = [width, height, Math.round(name.width)].join();
    if (layout !== this.layout) {
      this.layout = layout;
      this.build(view);
    }
    const { gl, data, a, b, lens } = this;
    const blend = view.still ? Math.round(view.blend) : view.blend;
    const fade = view.still ? Math.abs(view.blend * 2 - 1) : 1;
    const R = stage.radius;
    // A change takes almost one screen of scroll, so the match looks that far ahead.
    if (this.last.from >= 0 && from !== to) {
      const back = from < this.last.from;
      if (back && from > 0) this.match(to, from, view, roll - 0.85 * TURN);
      else if (!back && (from > this.last.from || (this.last.blend === 0 && view.blend > 0))) {
        this.match(from, to, view, roll + 0.85 * TURN);
      }
    }
    this.last = { from, blend: view.blend };

    // The lens looks through the page of text, and it follows a pointer that is near.
    const near = pointer.strength * step(1.5, 1.2, Math.hypot(pointer.x - stage.x, pointer.y - stage.y) / R);
    lens.x = mix(stage.x + R * 0.22 * Math.sin(time * 0.3 + roll * 2.2), pointer.x, near);
    lens.y = mix(stage.y + R * 0.16 * Math.sin(time * 0.45 + 1 + roll * 3.1), pointer.y, near);
    lens.radius = R * 0.5;
    const lensOn = from === 2 ? 1 - step(0, 0.4, blend) : to === 2 ? step(0.6, 1, blend) : 0;

    let n = 0;
    for (const w of this.words) {
      const t = blend <= 0 ? 0 : blend >= 1 ? 1 : step(w.delay * 0.4, w.delay * 0.4 + 0.6, blend);
      if (t < 1) this.place(from, w, view, a);
      if (t > 0) this.place(to, w, view, b);
      const p = t === 0 ? a : b;
      let { x, y, dx, dy, curve, zoom, light, warm } = p;
      if (t > 0 && t < 1) {
        // All words turn around the shape in one direction, more in the middle than far away.
        const flight = Math.sin(t * Math.PI);
        const ox = mix(a.x, b.x, t) - stage.x;
        const oy = mix(a.y, b.y, t) - stage.y;
        const twist = (-0.4 * flight) / (1 + (ox * ox + oy * oy) / (R * R * 1.7));
        const c = Math.cos(twist);
        const s = Math.sin(twist);
        const near = 1 + 0.08 * w.depth * flight;
        x = stage.x + (ox * c - oy * s) * near;
        y = stage.y + (ox * s + oy * c) * near;
        dx = mix(a.dx, b.dx, t);
        dy = mix(a.dy, b.dy, t);
        curve = mix(a.curve, b.curve, t);
        zoom = mix(a.zoom, b.zoom, t) * (1 + 0.15 * w.depth * flight);
        light = mix(a.light, b.light, t) * (1 - 0.35 * flight);
        warm = mix(a.warm, b.warm, t);
      }
      const orbit = Math.min(w.slots[0].row, ORBITS - 1);
      const born = step(0, 0.5, view.intro * 1.4 - orbit * 0.16) * fade;
      const globe = (from === 3 ? 1 - t : 0) + (to === 3 && from !== 3 ? t : 0);
      const globeX = from === 3 ? a.x : b.x;
      const globeY = from === 3 ? a.y : b.y;

      for (let i = 0; i < w.text.length; i++) {
        const along = (i - (w.text.length - 1) / 2) * letter[0];
        const sag = (curve * (along * zoom) ** 2) / 2;
        let px = x + dx * along * zoom - dy * sag;
        let py = y + dy * along * zoom + dx * sag;
        let size = zoom;
        let glow = light;
        let amber = warm;
        if (globe > 0) {
          const flatX = (globeX + along * zoom - stage.x) / R;
          const flatY = (globeY - stage.y) / R;
          const row = Math.sqrt(Math.max(1 - flatY * flatY, 0.0001));
          const side = Math.min(Math.max(flatX / row, -1), 1);
          const ballY = round(flatY);
          const ballX = round(side) * Math.sqrt(1 - ballY * ballY);
          px += (ballX - flatX) * R * globe;
          py += (ballY - flatY) * R * globe;
          size *= mix(1, Math.min(Math.sqrt(roundness(side) * roundness(flatY)), roundness(side) * 1.1), globe);
          const [day, dusk] = this.earth(ballX, ballY, view);
          // `light` already holds the globe at full light, for its edge.
          const edge = from === 3 ? a.light : b.light;
          glow += (day - 1) * edge * globe;
          amber += dusk * globe;
        }
        if (lensOn > 0) {
          const ox = px - lens.x;
          const oy = py - lens.y;
          const d = Math.hypot(ox, oy) / lens.radius;
          if (d < 1) {
            const power = 1.7 * lensOn;
            const grow = (power + 1) / (power * d + 1);
            px = lens.x + ox * grow;
            py = lens.y + oy * grow;
            size *= Math.min(grow, 1.15 * (power + 1) / (power * d + 1) ** 2);
            const inside = step(0.85, 0.35, d) * lensOn;
            glow = mix(glow, 0.95, inside);
            // The line in the middle is the match.
            amber = Math.max(amber, inside * step(1.1, 0.6, Math.abs(oy) / (letter[1] * zoom)));
          }
        }

        // Text stays clear.
        let free = 1;
        let cap = 2;
        if (from === 0 && blend < 1) {
          free = step(0.85, 1.15, Math.hypot((px - name.x) / (name.width * 0.62), (py - name.y) / (name.height * 0.78)));
          const under = step(view.textTop - 90, view.textTop - 20, py) * step(0, 0.12, blend);
          free *= 1 - under * (narrow ? 1 : 1 - step(0.4, 0.52, px / width));
        } else if (from < 3 || (from === 3 && blend <= 0)) {
          free = narrow ? step(0.62, 0.5, py / height) : step(0.4, 0.5, px / width);
        } else if (from === 3) {
          const over = narrow ? step(0.5, 0.62, py / height) : 1 - step(0.4, 0.5, px / width);
          cap = mix(2, QUIET, Math.max(over, step(view.textTop - 90, view.textTop - 10, py)));
        }
        glow = Math.min(glow, cap) * free * born;
        if (glow < 0.012) continue;
        if (from < 4 && !view.still) {
          flow.read(px, py);
          px += flow.x * 34 * free;
          py += flow.y * 34 * free;
        }

        const wide = letter[0] * size;
        const high = letter[1] * size;
        const code = w.text.charCodeAt(i) - 32;
        const u = (code % 16) / 16;
        const v = Math.floor(code / 16) / 6;
        for (const [cx, cy] of CORNERS) {
          const ox = (cx - 0.5) * wide;
          const oy = (cy - 0.5) * high;
          data[n++] = px + ox * dx - oy * dy;
          data[n++] = py + ox * dy + oy * dx;
          data[n++] = u + (0.02 + 0.96 * cx) / 16;
          data[n++] = v + (0.02 + 0.96 * cy) / 6;
          data[n++] = glow;
          data[n++] = Math.min(amber, 1);
          data[n++] = t;
        }
      }
    }

    gl.clearColor(0.027, 0.043, 0.141, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    this.drawGlow(view);
    gl.useProgram(this.program);
    gl.uniform2f(gl.getUniformLocation(this.program, "size"), width, height);
    gl.uniform3fv(gl.getUniformLocation(this.program, "sky"), [...SKY[from], ...SKY[to]]);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, n), gl.DYNAMIC_DRAW);
    let offset = 0;
    for (const [attribute, count] of [["place", 2], ["look", 4], ["part", 1]] as const) {
      const location = gl.getAttribLocation(this.program, attribute);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, count, gl.FLOAT, false, FLOATS * 4, offset);
      offset += count * 4;
    }
    gl.drawArrays(gl.TRIANGLES, 0, n / FLOATS);
  }

  private drawGlow({ width, height, narrow, stage, time, ring, call, still }: View) {
    if (ring < 0.01) return;
    const { gl, glow } = this;
    const ratio = gl.drawingBufferWidth / width;
    const breath = still ? 0.5 : 0.5 + 0.5 * Math.sin(time * 0.9);
    const power = mix(0.08 + 0.03 * breath, 0.07 + 0.14 * call.loud, call.on) * ring * ring;
    const amber = call.visitor * call.on;
    gl.useProgram(glow);
    gl.uniform4f(gl.getUniformLocation(glow, "ring"), stage.x * ratio, stage.y * ratio, stage.radius * ratio, height * ratio);
    gl.uniform4f(gl.getUniformLocation(glow, "color"), mix(0.5, 0.95, amber), mix(0.27, 0.6, amber), mix(0.95, 0.24, amber), power);
    // The text has no light behind it: below the ring on a phone, to the left on a large screen.
    if (narrow) gl.uniform4f(gl.getUniformLocation(glow, "clear"), height * 0.6 * ratio, height * 0.42 * ratio, 1, 0);
    else gl.uniform4f(gl.getUniformLocation(glow, "clear"), width * 0.36 * ratio, width * 0.54 * ratio, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.corners);
    const corner = gl.getAttribLocation(glow, "corner");
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
