import { ASSISTANT } from "./content";

const { name } = ASSISTANT;
/** Most of these say who she is: the AI assistant of Ishaan. */
const HELLO = [
  `Hi, I'm ${name}, Ishaan's AI assistant.`,
  `Hey, ${name} here. I'm the AI assistant Ishaan built.`,
  `Hello! You're talking to ${name}, Ishaan's AI assistant.`,
  `Hey there. My name is ${name}, and I'm an AI assistant to Ishaan.`,
  `Oh good, a human. I'm ${name}, the AI assistant around here.`,
  `Welcome in. This is ${name}, Ishaan's AI assistant.`,
  `You clicked it. Good call. I'm ${name}.`,
];
const HOOK = [
  "What are you building these days?",
  "Ask me about Ishaan's work, or anything else.",
  "Want the short version of Ishaan's work, or the interesting one?",
  "Do you have a project in mind, or are you just curious?",
  "Work, tech, or something completely different?",
  "Interrupt me any time. Where do we start?",
  "Go on, ask me something hard.",
  "What would you like to know first?",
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
