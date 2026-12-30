import { CALL } from "./content";

export type Question = {
  name: string;
  type: string;
  position: number;
  enabled: boolean;
  required: boolean;
  answer_choices: string[];
};
export type Month = { duration: number; questions: Question[]; times: string[] };
export type Booking = { cancelUrl: string; rescheduleUrl: string };

type EventType = {
  uri: string;
  scheduling_url: string;
  duration: number;
  custom_questions: Question[];
  locations: { kind: string; location?: string }[] | null;
};

const DAY = 24 * 60 * 60 * 1000;
// Calendly returns at most 31 days for each request.
const MAX_RANGE = 31 * DAY;

export class CalendlyError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

async function calendly<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = process.env.CALENDLY_TOKEN;
  if (!token) throw new CalendlyError(503, "CALENDLY_TOKEN is not set");
  const response = await fetch(`https://api.calendly.com${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(15_000),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new CalendlyError(response.status, `${body.title}: ${body.message}`);
  return body;
}

async function eventType() {
  const cache = { next: { revalidate: 300 } };
  const { resource } = await calendly<{ resource: { uri: string } }>("/users/me", cache);
  const query = new URLSearchParams({ user: resource.uri, active: "true", count: "100" });
  const { collection } = await calendly<{ collection: EventType[] }>(`/event_types?${query}`, cache);
  const found = collection.find((item) => item.scheduling_url === CALL);
  if (!found) throw new CalendlyError(404, `No active event type has the address ${CALL}`);
  return found;
}

/** Open times for a month such as "2027-01", with a margin of one day for all time zones. */
export async function readMonth(month: string): Promise<Month> {
  const first = new Date(`${month}-01T00:00:00Z`);
  const next = Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 1);
  // Whole minutes let visitors who come together share one cached answer.
  const soon = Math.ceil(Date.now() / 60_000) * 60_000 + 60_000;
  const start = Math.max(first.getTime() - DAY, soon);
  const end = next + DAY;
  const type = await eventType();

  const ranges: [number, number][] = [];
  for (let from = start; from < end; from += MAX_RANGE) ranges.push([from, Math.min(from + MAX_RANGE, end)]);
  const pages = await Promise.all(
    ranges.map(([from, to]) => {
      const query = new URLSearchParams({
        event_type: type.uri,
        start_time: new Date(from).toISOString(),
        end_time: new Date(to).toISOString(),
      });
      return calendly<{ collection: { status: string; start_time: string }[] }>(
        `/event_type_available_times?${query}`,
        { next: { revalidate: 30 } },
      );
    }),
  );
  const times = pages.flatMap((page) => page.collection)
    .filter((slot) => slot.status === "available")
    .map((slot) => new Date(slot.start_time).toISOString());
  return {
    duration: type.duration,
    questions: type.custom_questions.filter((question) => question.enabled),
    times: [...new Set(times)].sort(),
  };
}

export async function book(call: {
  start: string;
  name: string;
  email: string;
  timezone: string;
  answers: Record<string, string>;
}): Promise<Booking> {
  const type = await eventType();
  const place = type.locations?.[0];
  if (place && ["ask_invitee", "outbound_call"].includes(place.kind)) {
    throw new CalendlyError(501, "This event type asks the visitor for a location");
  }
  const { resource } = await calendly<{ resource: { cancel_url: string; reschedule_url: string } }>("/invitees", {
    method: "POST",
    cache: "no-store",
    body: JSON.stringify({
      event_type: type.uri,
      start_time: call.start,
      invitee: { name: call.name, email: call.email, timezone: call.timezone },
      ...(place && { location: { kind: place.kind, ...(place.location && { location: place.location }) } }),
      questions_and_answers: type.custom_questions
        .filter((question) => question.enabled && call.answers[question.name])
        .map(({ name, position }) => ({ question: name, answer: call.answers[name], position })),
    }),
  });
  return { cancelUrl: resource.cancel_url, rescheduleUrl: resource.reschedule_url };
}
