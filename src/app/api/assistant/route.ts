import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";
import { NextRequest, NextResponse } from "next/server";
import { ASSISTANT } from "@/lib/content";

/** Gives a visitor a pass for one call with the voice agent. The API key stays here. */
export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== request.headers.get("host")) {
    return NextResponse.json({ error: "The request must come from this site" }, { status: 403 });
  }
  if (!process.env.ELEVENLABS_API_KEY) {
    console.error("Assistant: ELEVENLABS_API_KEY is not set");
    return NextResponse.json({ error: "The voice agent is not available" }, { status: 503 });
  }
  try {
    const { token } = await new ElevenLabsClient().conversationalAi.conversations.getWebrtcToken({ agentId: ASSISTANT.id });
    return NextResponse.json({ token });
  } catch (error) {
    console.error("Assistant:", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "The voice agent is not available" }, { status: 502 });
  }
}
