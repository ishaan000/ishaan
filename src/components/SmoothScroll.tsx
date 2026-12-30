"use client";

import Lenis from "lenis";
import { useEffect } from "react";

/** A trackpad reports -3 wheel units for each pixel. A mouse wheel reports steps of 120. */
const isTrackpad = (event: Event) => {
  const { deltaX, deltaY, wheelDeltaX, wheelDeltaY } = event as WheelEvent & {
    wheelDeltaX?: number;
    wheelDeltaY?: number;
  };
  return deltaY !== 0 ? wheelDeltaY === -3 * deltaY : deltaX !== 0 && wheelDeltaX === -3 * deltaX;
};

/**
 * Turns the steps of a mouse wheel into a glide. A trackpad and a touch screen are already
 * smooth, so they keep direct control. Reduced motion keeps the browser default.
 */
export function SmoothScroll() {
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let lenis: Lenis | undefined;
    const update = () => {
      lenis?.destroy();
      lenis = reduced.matches
        ? undefined
        : new Lenis({
            autoRaf: true,
            lerp: 0.12,
            anchors: { duration: 1.2, easing: (t) => 1 - (1 - t) ** 4 },
            virtualScroll: ({ event }) => {
              if (!isTrackpad(event)) return true;
              // The hand wins over a glide that still runs.
              if (lenis?.isScrolling === "smooth") lenis.scrollTo(window.scrollY, { immediate: true, force: true });
              return false;
            },
            // A long message must still scroll inside its own field.
            prevent: (node) =>
              node instanceof HTMLTextAreaElement && node.scrollHeight > node.clientHeight,
          });
    };
    update();
    reduced.addEventListener("change", update);
    return () => {
      reduced.removeEventListener("change", update);
      lenis?.destroy();
    };
  }, []);

  return null;
}
