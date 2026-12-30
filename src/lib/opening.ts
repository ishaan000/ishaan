import { ASSISTANT } from "./content";

const { name } = ASSISTANT;
const HELLO = [
  `Hey, I'm ${name}.`, `Hi, ${name} here.`, `Oh good, a human. I'm ${name}.`, `Hello! ${name} speaking.`,
  `Hey there. I'm ${name}, the talkative part of this site.`, `You clicked it. Good call. I'm ${name}.`,
];
const HOOK = [
  "What's on your mind?", "What are you building these days?", "Ask me something hard.",
  "Want the short version of Ishaan, or the interesting one?", "What brought you here?",
  "Go on, try to stump me.", "Work, tech, or something completely different?", "Interrupt me any time. Where do we start?",
];
/** One angle for each call, so that two calls about the same topic do not sound the same. */
const ANGLE = [
  "how a conversation feels, second by second", "what breaks when real people use a product",
  "how to test something that never says the same thing twice", "how to be the first engineer in the room",
  "what to leave out of a product", "what is at stake when AI works in healthcare", "how small teams move fast",
];

const KEY = "viki-said";
const read = (): string[] => {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
};

/** Keeps her last lines in this browser tab, so that a second call does not repeat the first one. */
export function remember(line: string) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify([...read(), line.slice(0, 240)].slice(-14)));
  } catch {
    // Without storage, she only forgets.
  }
}

export function openingFor() {
  const said = read();
  const pick = (lines: string[]) => {
    const fresh = lines.filter((line) => !said.some((old) => old.includes(line)));
    const from = fresh.length ? fresh : lines;
    return from[Math.floor(Math.random() * from.length)];
  };
  return {
    opening: `${pick(HELLO)} ${pick(HOOK)}`,
    angle: ANGLE[Math.floor(Math.random() * ANGLE.length)],
    before: said.length ? said.join(" / ") : "Nothing. This is the first call.",
  };
}
