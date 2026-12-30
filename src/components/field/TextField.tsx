"use client";

import { useEffect, useRef } from "react";
import { Flow } from "./flow";
import { LAND_BITS, LAND_HEIGHT, LAND_WIDTH } from "./land";
import { FRAGMENT, VERTEX } from "./shader";

const WORDS =
  "Medha answers questions about my experience . Seeker finds the job . Footprint AI tracks your carbon . " +
  "voice in . voice out . sub-500ms . LiveKit . Twilio . SIP trunk . Langfuse . trace . token . turn . eval . prompt . " +
  "Hamming.ai . ElevenLabs . Cartesia . Retell . agent . MCP . Claude . 35+ clinics . 10K calls a day . " +
  "rain . thunder . long hikes . open sky . solitude . community . ";

// One full loop of the words, so that the stream never breaks a word.
const TEXT_WIDTH = WORDS.length;
const TEXT_HEIGHT = 64;
// How far a scene moves as it enters or leaves, in screen heights. On small screens the text
// is below the scene, so the scene moves less and stays clear of it.
const TRAVEL = 0.6;
const TRAVEL_NARROW = 0.12;

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
    throw new Error(gl.getShaderInfoLog(shader) ?? "Shader error");
  }
  return shader;
}

function wordTexture() {
  const data = new Uint8Array(TEXT_WIDTH * TEXT_HEIGHT);
  for (let y = 0; y < TEXT_HEIGHT; y++) {
    for (let x = 0; x < TEXT_WIDTH; x++) {
      data[y * TEXT_WIDTH + x] = WORDS.charCodeAt((x + y * 71) % WORDS.length) - 32;
    }
  }
  return data;
}

function landTexture() {
  const bits = atob(LAND_BITS);
  return Uint8Array.from({ length: LAND_WIDTH * LAND_HEIGHT }, (_, i) =>
    bits.charCodeAt(i >> 3) & (128 >> i % 8) ? 255 : 0,
  );
}

/** Draws ASCII 32 to 127 on a 16 x 6 sheet. */
function glyphSheet(font: string, cell: [number, number], scale: number) {
  const canvas = document.createElement("canvas");
  const width = Math.ceil(cell[0] * scale);
  const height = Math.ceil(cell[1] * scale);
  canvas.width = width * 16;
  canvas.height = height * 6;
  const context = canvas.getContext("2d")!;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#fff";
  context.font = `600 ${height * 0.74}px ${font}`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  for (let i = 0; i < 96; i++) {
    context.fillText(
      String.fromCharCode(i + 32),
      ((i % 16) + 0.5) * width,
      (Math.floor(i / 16) + 0.54) * height,
      width,
    );
  }
  return canvas;
}

/**
 * The living text behind the page. Sections choose the scene with `data-scene`,
 * and `data-calm` marks the block that the first scene keeps clear.
 */
export function TextField() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const gl = canvas?.getContext("webgl", { alpha: false, antialias: false });
    if (!canvas || !gl) return;

    const program = gl.createProgram()!;
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(gl.getAttribLocation(program, "position"), 2, gl.FLOAT, false, 0, 0);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

    const at = (name: string) => gl.getUniformLocation(program, name);
    const u = {
      size: at("size"), ratio: at("ratio"), cell: at("cell"), time: at("time"), intro: at("intro"),
      pointer: at("pointer"), calm: at("calm"), stage: at("stage"), narrow: at("narrow"),
      sceneA: at("sceneA"), sceneB: at("sceneB"), blend: at("blend"), travel: at("travel"), roll: at("roll"),
      flowSpan: at("flowSpan"),
    };
    const texture = (unit: number, name: string, filter: number) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.uniform1i(at(name), unit);
    };
    const bytes = (width: number, height: number, data: Uint8Array) =>
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, width, height, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, data);
    gl.uniform1f(at("wordCount"), TEXT_WIDTH);
    texture(1, "words", gl.NEAREST);
    bytes(TEXT_WIDTH, TEXT_HEIGHT, wordTexture());
    texture(2, "land", gl.LINEAR);
    bytes(LAND_WIDTH, LAND_HEIGHT, landTexture());
    texture(3, "flow", gl.LINEAR);
    texture(0, "glyphs", gl.LINEAR);

    const font = getComputedStyle(canvas).fontFamily;
    const sections = [...document.querySelectorAll<HTMLElement>("[data-scene]")];
    const calm = document.querySelector<HTMLElement>("[data-calm]");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const pointer = { x: 0, y: 0, strength: 0, tx: 0, ty: 0, target: 0 };
    let flow = new Flow(1, 1);
    let width = 0;
    let height = 0;
    let travel = 0;
    let frame = 0;
    let last = 0;
    let time = 4;
    let intro = 0;
    // Position in the list of scenes. 1.5 is halfway between the second and the third.
    let place = 0;
    // Screens scrolled. It drives the words and the shapes, so the field never stops during a scroll.
    let roll = 0;

    const resize = () => {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      gl.viewport(0, 0, canvas.width, canvas.height);
      const narrow = width <= 860;
      travel = height * (narrow ? TRAVEL_NARROW : TRAVEL);
      const cell: [number, number] = narrow ? [7, 12.5] : [8.5, 15];
      gl.uniform2f(u.size, width, height);
      gl.uniform1f(u.ratio, ratio);
      gl.uniform2f(u.cell, ...cell);
      gl.uniform1f(u.narrow, narrow ? 1 : 0);
      if (narrow) gl.uniform3f(u.stage, width / 2, height * 0.33, Math.min(width * 0.42, height * 0.22));
      else gl.uniform3f(u.stage, width * 0.69, height * 0.53, Math.min(width * 0.27, height * 0.4));
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, glyphSheet(font, cell, ratio * 2));
      flow = new Flow(width, height);
      gl.uniform2f(u.flowSpan, ...flow.span);
      sendFlow();
    };

    const sendFlow = () => {
      gl.activeTexture(gl.TEXTURE3);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, flow.columns, flow.rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, flow.bytes);
      gl.activeTexture(gl.TEXTURE0);
    };

    /** Two neighboring scenes blend while the next section comes into view. */
    const scrollPlace = () => {
      let sum = 0;
      for (let i = 1; i < sections.length; i++) {
        const top = sections[i].getBoundingClientRect().top;
        const passed = Math.min(Math.max((height * 0.95 - top) / (height * 0.85), 0), 1);
        if (passed === 0) break;
        sum += passed * passed * (3 - 2 * passed);
      }
      return sum;
    };

    const draw = () => {
      const current = Math.floor(place);
      const blend = place - current;
      const next = Math.min(current + 1, sections.length - 1);
      gl.uniform1f(u.sceneA, Number(sections[current].dataset.scene));
      gl.uniform1f(u.sceneB, Number(sections[next].dataset.scene));
      gl.uniform1f(u.blend, blend);
      gl.uniform1f(u.travel, travel);
      if (calm) {
        const box = calm.getBoundingClientRect();
        gl.uniform4f(
          u.calm,
          box.left + box.width / 2,
          // The first scene travels up as it leaves, so the clear area compensates.
          box.top + box.height / 2 + (current === 0 ? blend * travel : 0),
          box.width * (width <= 860 ? 0.64 : 0.68),
          box.height * (width <= 860 ? 0.72 : 0.85),
        );
      }
      gl.uniform1f(u.time, time);
      gl.uniform1f(u.roll, roll);
      gl.uniform1f(u.intro, intro);
      gl.uniform3f(u.pointer, pointer.x, pointer.y, pointer.strength);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const tick = (now: number) => {
      // The first frame can carry a time from before `start`. Time must not run backward.
      const elapsed = Math.max(now - last, 0) / 1000;
      const delta = Math.min(elapsed, 0.05);
      last = now;
      time += delta;
      intro = Math.min(intro + elapsed / 1.4, 1);
      const ease = 1 - Math.exp(-delta * 8);
      pointer.x += (pointer.tx - pointer.x) * ease;
      pointer.y += (pointer.ty - pointer.y) * ease;
      pointer.strength += (pointer.target - pointer.strength) * ease;
      flow.step(delta);
      sendFlow();
      const follow = 1 - Math.exp(-delta * 14);
      place += (scrollPlace() - place) * follow;
      roll += (window.scrollY / height - roll) * follow;
      draw();
      frame = requestAnimationFrame(tick);
    };
    const still = () => {
      if (!reduced.matches) return;
      place = scrollPlace();
      draw();
    };
    const start = () => {
      cancelAnimationFrame(frame);
      if (reduced.matches) {
        intro = 1;
        pointer.strength = 0;
        place = scrollPlace();
        draw();
      } else {
        last = performance.now();
        // After a refresh, the browser restores the scroll. Begin there, not at the first scene.
        place = scrollPlace();
        roll = window.scrollY / height;
        frame = requestAnimationFrame(tick);
      }
    };
    const onResize = () => {
      resize();
      still();
    };
    let hand: { x: number; y: number; at: number } | null = null;
    const stir = (x: number, y: number, at: number) => {
      if (reduced.matches) return;
      if (hand && at - hand.at < 120) flow.push(hand.x, hand.y, x, y, (at - hand.at) / 1000);
      hand = { x, y, at };
    };
    const onTouch = (event: TouchEvent) => {
      if (event.type === "touchstart") hand = null;
      stir(event.touches[0].clientX, event.touches[0].clientY, event.timeStamp);
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      stir(event.clientX, event.clientY, event.timeStamp);
      pointer.tx = event.clientX;
      pointer.ty = event.clientY;
      if (pointer.target === 0 && pointer.strength < 0.05) {
        pointer.x = pointer.tx;
        pointer.y = pointer.ty;
      }
      pointer.target = 1;
    };
    const onLeave = () => {
      pointer.target = 0;
    };

    let stopped = false;
    document.fonts.load(`600 20px ${font}`).finally(() => {
      if (stopped) return;
      resize();
      start();
      window.addEventListener("resize", onResize);
    });
    window.addEventListener("scroll", still, { passive: true });
    window.addEventListener("pointermove", onMove);
    window.addEventListener("touchstart", onTouch, { passive: true });
    window.addEventListener("touchmove", onTouch, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    reduced.addEventListener("change", start);
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", still);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("touchstart", onTouch);
      window.removeEventListener("touchmove", onTouch);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      reduced.removeEventListener("change", start);
    };
  }, []);

  return <canvas ref={ref} className="field" aria-hidden="true" />;
}
