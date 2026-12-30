/** The live sound of a call with the voice agent, from 0 to 1. */
type Levels = { agent: number; visitor: number };
/** A call as the page draws it: `on` fades it in, `loud` is the sound, `visitor` is who speaks. */
export type Call = { on: number; loud: number; visitor: number };

let source: (() => Levels) | null = null;

export const setVoice = (read: (() => Levels) | null) => {
  source = read;
};
export const inCall = () => source !== null;

/** Moves `call` toward the sound of this moment. */
export function hear(call: Call, delta: number) {
  const voice = source?.();
  call.on += ((voice ? 1 : 0) - call.on) * (1 - Math.exp(-delta * 4));
  // Quiet room noise does not count. The shape rises fast with a sound and falls slowly after it.
  const sound = voice ? Math.min(Math.max(Math.max(voice.agent, voice.visitor) - 0.04, 0) * 2.2, 1) : 0;
  call.loud += (sound - call.loud) * (1 - Math.exp(-delta * (sound > call.loud ? 18 : 6)));
  if (voice && sound > 0.05) {
    const visitor = voice.visitor > voice.agent ? 1 : 0;
    call.visitor += (visitor - call.visitor) * (1 - Math.exp(-delta * 7));
  }
}

/** Where the voice ring is on the screen. `near` is 1 when the ring is complete, 0 when it is gone. */
export const ring = { x: 0, y: 0, radius: 1, near: 0 };
