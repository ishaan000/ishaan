"use client";

import type { Conversation } from "@elevenlabs/client";
import { ArrowDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AssistantLight } from "@/components/AssistantLight";
import { ASSISTANT } from "@/lib/content";
import { desk } from "@/lib/desk";
import { openingFor, remember } from "@/lib/opening";
import { setVoice } from "@/lib/voice";

const { name } = ASSISTANT;
const ABOUT = "She knows my work inside out. Ask her anything. If you want to know more, she will book us a call.";
const BLOCKED = "Your browser blocked the microphone. Allow it, then try again.";
const NO_MIC = "I cannot find a microphone. Connect one, then try again.";
const AWAY = `${name} is not available now. Book a call and talk to me instead.`;
const DROPPED = "The call dropped. Try again.";

const closed = "The calendar is not available. Offer the visitor the Book a call button on the page.";
const SECTIONS = ["experience", "seeker", "footprint", "about", "contact", "talk"];
/** A click on a link to the section, so that the page glides there as it does for a visitor. */
function showSection({ section = "" }: { section?: string }) {
  if (!SECTIONS.includes(section)) return `There is no such section. Use one of: ${SECTIONS.join(", ")}.`;
  const link = document.createElement("a");
  link.href = `#${section}`;
  document.body.append(link);
  link.click();
  link.remove();
  return `The visitor sees the ${section} section now.`;
}

const clientTools = {
  show_section: showSection,
  find_times: (input: { day?: string }) => desk.current?.findTimes(input) ?? closed,
  choose_time: (input: { day?: string; time?: string }) => desk.current?.chooseTime(input) ?? closed,
  fill_details: (input: { name?: string; email?: string; topic?: string }) => desk.current?.fillDetails(input) ?? closed,
  book_call: () => desk.current?.bookCall() ?? closed,
};

/** A section of its own: a live call with the agent. It continues while the visitor scrolls. */
export function Assistant() {
  const call = useRef<Conversation | null>(null);
  // Each start has a number. An old start that finishes late must not come back.
  const turn = useRef(0);
  const [live, setLive] = useState(false);
  // The light stays on the page after its first call, so that it can fade out.
  const [met, setMet] = useState(false);
  const [ready, setReady] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [said, setSaid] = useState("");
  const [notice, setNotice] = useState("");

  const stop = (message = "") => {
    turn.current++;
    const open = call.current;
    call.current = null;
    setVoice(null);
    setLive(false);
    setReady(false);
    setSpeaking(false);
    setSaid("");
    setNotice(message);
    void open?.endSession().catch(() => undefined);
  };

  useEffect(() => () => {
    turn.current++;
    setVoice(null);
    void call.current?.endSession().catch(() => undefined);
  }, []);

  const start = async () => {
    const mine = ++turn.current;
    const old = () => mine !== turn.current;
    setLive(true);
    setMet(true);
    setNotice("");
    let heard = false;
    try {
      // Ask first, so that a "no" does not use one of the calls of the day.
      const microphone = await navigator.mediaDevices.getUserMedia({ audio: true });
      microphone.getTracks().forEach((track) => track.stop());
      if (old()) return;
      const [{ Conversation }, response] = await Promise.all([
        import("@elevenlabs/client"),
        fetch("/api/assistant", { method: "POST" }),
      ]);
      if (!response.ok) throw new Error(`Status ${response.status}`);
      const { token } = await response.json();
      if (old()) return;
      const session = await Conversation.startSession({
        conversationToken: token,
        connectionType: "webrtc",
        clientTools,
        dynamicVariables: { ...openingFor(), today: new Date().toLocaleDateString("en-US", { dateStyle: "full" }) },
        stripAudioTags: true,
        onMessage: ({ role, message }) => {
          if (old() || role !== "agent") return;
          heard = true;
          setSaid(message);
          remember(message);
        },
        onModeChange: ({ mode }) => {
          if (!old()) setSpeaking(mode === "speaking");
        },
        onDisconnect: ({ reason }) => {
          // ElevenLabs accepts a call over the daily limit, and then ends it before she speaks.
          if (!old()) stop(!heard ? AWAY : reason === "error" ? DROPPED : "");
        },
      });
      if (old()) return void session.endSession();
      call.current = session;
      setReady(true);
      setVoice(() => ({ agent: session.getOutputVolume(), visitor: session.getInputVolume() }));
    } catch (error) {
      if (old()) return;
      console.error("Error starting the voice agent:", error);
      const cause = error instanceof DOMException ? error.name : "";
      stop(cause === "NotAllowedError" ? BLOCKED : cause === "NotFoundError" ? NO_MIC : AWAY);
    }
  };

  const status = !ready ? `${name} is on the way` : speaking ? `${name} is talking` : `${name} is listening`;

  return (
    <div>
      <h2>Meet {name}.</h2>
      <p className="lead">{!live ? ABOUT : said || `${status}.`}</p>
      <div className="links">
        {live ? (
          <button className="button" type="button" onClick={() => stop()}>End the call</button>
        ) : (
          <button className="button" type="button" onClick={start}>Talk to {name}</button>
        )}
      </div>
      <p className="assistant-note" role="status">
        {notice || !live && <span className="dim">{name} is an AI. ElevenLabs transcribes the call.</span>}
      </p>
      {/* Without this, a visitor cannot know that the page continues. */}
      <a className="next" href="#seeker" aria-label="Go to the projects">
        <ArrowDown size={24} aria-hidden="true" />
      </a>
      {met && createPortal(
        <AssistantLight live={live} speaking={speaking} status={status} said={said} onStop={() => stop()} />,
        document.body,
      )}
    </div>
  );
}
