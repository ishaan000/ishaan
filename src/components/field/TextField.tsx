"use client";

import { useEffect, useRef } from "react";
import { Flow } from "./flow";
import { Swarm, TURN } from "./swarm";
import { type Call, hear, ring } from "@/lib/voice";

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
    throw new Error(gl.getShaderInfoLog(shader) ?? "Shader error");
  }
  return shader;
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
 * The living words behind the page (see swarm.ts). Sections choose the scene with `data-scene`,
 * and `data-calm` marks the block that the first scene keeps clear.
 */
export function TextField() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const gl = canvas?.getContext("webgl", { alpha: false, antialias: false });
    if (!canvas || !gl) return;

    const swarm = new Swarm(gl, (type, source) => compile(gl, type, source));
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    const font = getComputedStyle(canvas).fontFamily;
    const sections = [...document.querySelectorAll<HTMLElement>("[data-scene]")];
    const calm = document.querySelector<HTMLElement>("[data-calm]");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const pointer = { x: 0, y: 0, strength: 0, tx: 0, ty: 0, target: 0 };
    const call: Call = { on: 0, loud: 0, visitor: 0 };
    let flow = new Flow(1, 1);
    let width = 0;
    let height = 0;
    let letter: [number, number] = [8.5, 15];
    let frame = 0;
    let last = 0;
    let time = 4;
    let intro = 0;
    // Position in the list of scenes. 1.5 is halfway between the second and the third.
    let place = 0;
    // Follows the scroll. It turns the shapes, so the words never stop during a scroll.
    let roll = 0;

    // Center and radius of the scene.
    let stage: [number, number, number] = [0, 0, 1];

    const resize = () => {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      gl.viewport(0, 0, canvas.width, canvas.height);
      const narrow = width <= 860;
      letter = narrow ? [7, 12.5] : [8.5, 15];
      stage = narrow
        ? [width / 2, height * 0.33, Math.min(width * 0.42, height * 0.22)]
        : [width * 0.69, height * 0.53, Math.min(width * 0.27, height * 0.4)];
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, glyphSheet(font, letter, ratio * 2));
      flow = new Flow(width, height);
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
      if (!calm) return;
      const current = Math.floor(place);
      const next = Math.min(current + 1, sections.length - 1);
      const box = calm.getBoundingClientRect();
      const scenes = [Number(sections[current].dataset.scene), Number(sections[next].dataset.scene)];
      const blend = place - current;
      [ring.x, ring.y, ring.radius] = stage;
      ring.near = (scenes[0] === 1 ? 1 - blend : 0) + (scenes[1] === 1 && next !== current ? blend : 0);
      swarm.draw(
        {
          width, height, time, roll, intro, letter, pointer, call,
          narrow: width <= 860,
          still: reduced.matches,
          from: scenes[0],
          to: scenes[1],
          blend,
          ring: ring.near,
          textTop: (sections[next].querySelector("h2, h3") ?? sections[next]).getBoundingClientRect().top,
          name: { x: box.left + box.width / 2, y: box.top + box.height / 2, width: box.width, height: box.height },
          stage: { x: stage[0], y: stage[1], radius: stage[2] },
        },
        flow,
      );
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
      hear(call, delta);
      const follow = 1 - Math.exp(-delta * 45);
      const goal = scrollPlace();
      place = Math.abs(goal - place) < 0.0005 ? goal : place + (goal - place) * follow;
      roll += ((window.scrollY / height) * TURN - roll) * follow;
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
        roll = (window.scrollY / height) * TURN;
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
