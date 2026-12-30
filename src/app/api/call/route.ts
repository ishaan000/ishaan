import { NextRequest, NextResponse } from "next/server";
import { book, CalendlyError, readMonth } from "@/lib/calendly";

const YEAR = 366 * 24 * 60 * 60 * 1000;

function fail(error: unknown) {
  console.error("Calendly:", error instanceof Error ? error.message : error);
  const status = error instanceof CalendlyError ? error.status : 502;
  // 409: the time is gone. 503: this site cannot book, so the page shows Calendly's own calendar.
  const sent = status === 400 ? 409 : [401, 403, 404, 501, 503].includes(status) ? 503 : 502;
  return NextResponse.json({ error: "Calendly did not accept the request" }, { status: sent });
}

export async function GET(request: NextRequest) {
  const month = request.nextUrl.searchParams.get("month") ?? "";
  const time = Date.parse(`${month}-01T00:00:00Z`);
  if (!/^\d{4}-\d{2}$/.test(month) || !(Math.abs(time - Date.now()) < YEAR)) {
    return NextResponse.json({ error: "The month is not valid" }, { status: 400 });
  }
  try {
    return NextResponse.json(await readMonth(month));
  } catch (error) {
    return fail(error);
  }
}

const text = (value: unknown, max: number) =>
  typeof value === "string" && value.trim() && value.length <= max ? value.trim() : undefined;

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== request.headers.get("host")) {
    return NextResponse.json({ error: "The request must come from this site" }, { status: 403 });
  }
  const body = await request.json().catch(() => null);
  const name = text(body?.name, 200);
  const email = text(body?.email, 200);
  const timezone = text(body?.timezone, 100);
  const start = text(body?.start, 40);
  // People do not see the "website" field. A program that fills it is not a visitor.
  if (!name || !email?.includes("@") || !timezone || !start || !(Date.parse(start) > Date.now()) || body.website) {
    return NextResponse.json({ error: "Name, email, and a future time are required" }, { status: 422 });
  }
  const answers: Record<string, string> = {};
  for (const [question, answer] of Object.entries(body.answers ?? {})) {
    const value = text(answer, 5000);
    if (value) answers[question] = value;
  }
  try {
    return NextResponse.json(await book({ start, name, email, timezone, answers }), { status: 201 });
  } catch (error) {
    return fail(error);
  }
}
