/** What the voice agent can do in the calendar window. CallDialog fills this in. Each answer is for the agent. */
export type Desk = {
  findTimes: (input: { day?: string }) => Promise<string>;
  chooseTime: (input: { day?: string; time?: string }) => Promise<string>;
  fillDetails: (input: { name?: string; email?: string; topic?: string }) => string;
  bookCall: () => Promise<string>;
};

export const desk: { current: Desk | null } = { current: null };
