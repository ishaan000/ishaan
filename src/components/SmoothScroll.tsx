"use client";

import Lenis from "lenis";
import { useEffect } from "react";
import { swipeLimit } from "@/lib/swipe";

const FOLLOW = 0.26;
const LAND = 0.14;

/** Starts and stops softly, so that the visitor sees one screen become the next. */
const glide = { duration: 1.4, easing: (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2) };

/**
 * One path for each wheel and trackpad: the page follows with a short, soft delay, and the words
 * and the texts read the same position in the same frame. A touch screen keeps its own scroll,
 * and reduced motion keeps the browser default.
 */
export function SmoothScroll() {
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const limit = swipeLimit();
    let lenis: Lenis | undefined;
    const update = () => {
      lenis?.destroy();
      lenis = reduced.matches
        ? undefined
        : new Lenis({
            autoRaf: true,
            lerp: FOLLOW,
            virtualScroll: (step) => {
              const { event, deltaX, deltaY } = step;
              const other = event.ctrlKey || Math.abs(deltaX) >= Math.abs(deltaY) || document.querySelector("dialog[open]");
              if (!lenis || event.type !== "wheel" || other) return true;
              const next = limit(deltaY, lenis.targetScroll, event.timeStamp);
              // At the end of a long swipe, the page lands softly.
              lenis.options.lerp = next.held ? LAND : FOLLOW;
              step.deltaY = next.delta;
              if (next.delta !== 0) return true;
              if (event.cancelable) event.preventDefault();
              return false;
            },
            // A long message must still scroll inside its own field.
            prevent: (node) =>
              node instanceof HTMLTextAreaElement && node.scrollHeight > node.clientHeight,
          });
    };
    update();

    // Lenis can follow links too, but it lets the browser jump first, and that shows as a flash.
    const onLink = (event: MouseEvent) => {
      if (!lenis || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const hash = (event.target as Element).closest?.("a")?.getAttribute("href");
      const target = hash?.startsWith("#") && document.getElementById(hash.slice(1));
      if (!target) return;
      event.preventDefault();
      if (window.location.hash !== hash) window.history.pushState(null, "", hash);
      // The next Tab continues from the new place, as after a normal jump.
      target.tabIndex = -1;
      target.focus({ preventScroll: true });
      lenis.scrollTo(target, glide);
    };
    document.addEventListener("click", onLink);
    reduced.addEventListener("change", update);
    return () => {
      document.removeEventListener("click", onLink);
      reduced.removeEventListener("change", update);
      lenis?.destroy();
    };
  }, []);

  return null;
}
