"use client";

import { useEffect, useRef } from "react";
import { type Call, hear, ring } from "@/lib/voice";

const CELL = [7.5, 11] as const;
const DOCKED = 29;
const PURPLE = [190, 140, 255];
const AMBER = [255, 181, 71];

/**
 * The voice agent during a call: a light made of the words that she says. It lives in the voice ring, and it
 * leaves the ring to stay with a visitor who scrolls away. The density field comes from the
 * "Thoughtcrime" scene of github.com/ishaan000/reflow.
 */
export function AssistantLight({ live, speaking, status, said, onStop }: {
  live: boolean;
  speaking: boolean;
  status: string;
  said: string;
  onStop: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const slot = useRef<HTMLSpanElement>(null);
  const words = useRef("");
  const active = useRef(live);

  useEffect(() => {
    words.current = `${said || "Hello"} `.replace(/\s+/g, " ");
    active.current = live;
  });

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context || !bar.current || !slot.current) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const font = getComputedStyle(element).fontFamily;
    const calendar = document.querySelector<HTMLDialogElement>("dialog.call");
    const call: Call = { on: 0, loud: 0, visitor: 0 };
    let box = 0;
    let shown = 0;
    let away = ring.near > 0.5 ? 0 : 1;
    let time = 0;
    let last = performance.now();
    let frame = 0;

    const draw = (now: number) => {
      const delta = Math.min(Math.max(now - last, 0) / 1000, 0.05);
      last = now;
      time += delta;
      hear(call, delta);
      shown += ((active.current ? 1 : 0) - shown) * (1 - Math.exp(-delta * 6));
      if (!active.current && shown < 0.01) {
        context.clearRect(0, 0, element.width, element.height);
        frame = 0;
        return;
      }

      // The scroll carries the light out of the ring. Reduced motion changes the place at once.
      // The open calendar needs the room of the ring, so the light goes to its corner.
      const gone = calendar?.open ? 1 : Math.min(Math.max((0.97 - ring.near) / 0.6, 0), 1);
      if (reduced.matches) away = gone > 0.5 ? 1 : 0;
      else away += (gone * gone * (3 - 2 * gone) - away) * (1 - Math.exp(-delta * (calendar?.open ? 7 : 10)));
      if (bar.current) bar.current.dataset.docked = away > 0.6 && active.current ? "true" : "false";

      const size = Math.ceil(ring.radius * 0.84);
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      if (size !== box) {
        box = size;
        element.style.width = element.style.height = `${box}px`;
        element.width = element.height = Math.round(box * ratio);
      }
      const dock = slot.current!.getBoundingClientRect();
      const x = ring.x + (dock.left + dock.width / 2 - ring.x) * away;
      const arc = Math.sin(away * Math.PI) * -0.06 * window.innerHeight;
      const y = ring.y + (dock.top + dock.height / 2 - ring.y) * away + arc;
      element.style.transform = `translate(${x - box / 2}px, ${y - box / 2}px)`;

      const calm = reduced.matches ? 0 : 1;
      const breath = 1 + 0.035 * calm * Math.sin(time * 1.6);
      const base = (ring.radius * 0.25 + (DOCKED - ring.radius * 0.25) * away) * breath;
      const r = base * (0.55 + 0.45 * shown) * (1 + 0.16 * call.loud * calm);
      const color = PURPLE.map((c, i) => Math.round(c + (AMBER[i] - c) * call.visitor)).join();

      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, box, box);
      context.translate(box / 2, box / 2);
      if (away > 0.01) {
        // Over a text, the light brings its own piece of night.
        const night = context.createRadialGradient(0, 0, r, 0, 0, r * 1.45);
        night.addColorStop(0, `rgba(7,11,36,${0.94 * away * shown})`);
        night.addColorStop(1, "rgba(7,11,36,0)");
        context.fillStyle = night;
        context.fillRect(-box / 2, -box / 2, box, box);
      }
      const halo = context.createRadialGradient(0, 0, 0, 0, 0, Math.min(r * 1.75, box / 2));
      const heat = (0.18 + 0.2 * call.loud) * shown;
      halo.addColorStop(0, `rgba(${color},${heat})`);
      halo.addColorStop(0.45, `rgba(${color},${heat * 0.38})`);
      halo.addColorStop(1, `rgba(${color},0)`);
      context.fillStyle = halo;
      context.fillRect(-box / 2, -box / 2, box, box);

      const text = words.current;
      // Small letters in the corner keep the shape round.
      const scale = 1 - 0.36 * away;
      const wide = CELL[0] * scale;
      const high = CELL[1] * scale;
      context.font = `600 ${high * 0.86}px ${font}`;
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillStyle = `rgb(${color})`;
      const columns = Math.ceil((r * 1.4) / wide);
      const rows = Math.ceil((r * 1.4) / high);
      const wild = (0.05 + 0.2 * call.loud) * calm;
      let n = 0;
      for (let row = -rows; row <= rows; row++) {
        for (let column = -columns; column <= columns; column++) {
          const px = column * wide;
          const py = row * high;
          const angle = Math.atan2(py, px);
          const edge = r * (1 + wild * (0.6 * Math.sin(angle * 3 + time * 2.1) + 0.4 * Math.sin(angle * 5 - time * 2.9)));
          const d = Math.hypot(px, py) / edge;
          if (d > 1.05) continue;
          const letter = text[n++ % text.length];
          const wave = 0.5 + 0.5 * Math.sin(d * 5 - time * 3 * calm);
          const light = Math.min((1.05 - d) * 3.2, 1) * (0.4 + 0.45 * wave + 0.3 * call.loud + 0.25 * away);
          context.globalAlpha = Math.min(light * shown, 1);
          context.fillText(letter, px, py);
        }
      }
      context.globalAlpha = 1;
      frame = requestAnimationFrame(draw);
    };
    const wake = () => {
      if (frame || !active.current) return;
      last = performance.now();
      frame = requestAnimationFrame(draw);
    };
    wake();
    element.addEventListener("wake", wake);
    return () => {
      cancelAnimationFrame(frame);
      element.removeEventListener("wake", wake);
    };
  }, []);

  // A new call wakes the drawing, which sleeps between calls.
  useEffect(() => {
    if (live) canvas.current?.dispatchEvent(new Event("wake"));
  }, [live]);

  return (
    <>
      <div className="assistant-live" ref={bar} data-speaking={speaking || undefined}>
        <span className="assistant-slot" ref={slot} />
        <span role="status">{live ? status : ""}</span>
        <button type="button" onClick={onStop}>End</button>
      </div>
      <canvas className="assistant-light" ref={canvas} aria-hidden="true" />
    </>
  );
}
