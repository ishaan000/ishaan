/**
 * A trackpad keeps sending scroll steps after the fingers leave, so one strong swipe could fly
 * over a whole screen. This lets one swipe go to the next large screen at most. The next swipe,
 * a slow scroll, and a very fast swipe go on without a stop.
 */
/** Milliseconds without a step that end a swipe. */
const PAUSE = 120;
/** Pixels for each millisecond. A slower scroll never stops. */
const SLOW = 0.5;
/** A swipe this fast wants to go far, so it does not stop either. */
const FAST = 11;
/** How long a steady push waits at a screen. */
const HOLD = 180;
/** The browser joins steps when it is busy, so the speed comes from a short time, not one step. */
const WINDOW = 80;

/** The places where the large screens, and the first section after them, are complete. */
function stops() {
  const bar = document.querySelector<HTMLElement>(".nav")?.offsetHeight ?? 0;
  const found = [...document.querySelectorAll<HTMLElement>(".project, .project + .section")];
  return [0, ...found.map((el) => el.getBoundingClientRect().top + window.scrollY - (el.matches(".project") ? 0 : bar))];
}

/** A screen that is almost in place is already seen, so it does not stop the swipe. */
function nextStop(from: number, down: boolean) {
  const seen = window.innerHeight * 0.35;
  return down ? stops().find((y) => y > from + seen) : stops().findLast((y) => y < from - seen);
}

export function swipeLimit() {
  let last = 0;
  let down = true;
  let stop: number | undefined;
  let held = false;
  let peak = 0;
  let low = 0;
  let steps: { at: number; size: number }[] = [];
  let speeds: { at: number; speed: number }[] = [];

  const speedAt = (at: number, size: number) => {
    steps = [...steps.filter((step) => at - step.at < WINDOW), { at, size }];
    return steps.reduce((sum, step) => sum + step.size, 0) / WINDOW;
  };

  /** True when the hand pushes again: the speed grows after it faded, or it does not fade. */
  const pushed = (at: number, speed: number) => {
    if (speed > peak) {
      // The swipe still gets faster, so the fade starts later.
      peak = low = speed;
      speeds = [];
    }
    low = Math.min(low, speed);
    speeds.push({ at, speed });
    while (speeds.length > 1 && at - speeds[1].at >= HOLD) speeds.shift();
    const again = low < peak * 0.6 && speed > low * 1.5 + 0.4;
    const steady = at - speeds[0].at >= HOLD && speed >= SLOW && speed > speeds[0].speed * 0.85;
    return again || steady || speed > FAST;
  };

  /** Takes a scroll step and the place where the page goes now. Returns the step to use. */
  return (delta: number, from: number, at: number) => {
    if (delta === 0) return { delta, held };
    const speed = speedAt(at, Math.abs(delta));
    const fresh = at - last > PAUSE || delta > 0 !== down || (held && pushed(at, speed));
    last = at;
    down = delta > 0;
    if (fresh) {
      held = false;
      stop = nextStop(from, down);
    }
    if (held) return { delta: 0, held };
    if (stop === undefined || (down ? from + delta <= stop : from + delta >= stop)) return { delta, held };
    if (speed < SLOW || speed > FAST) {
      stop = nextStop(stop, down);
      return { delta, held };
    }
    held = true;
    peak = low = speed;
    speeds = [{ at, speed }];
    return { delta: stop - from, held };
  };
}
