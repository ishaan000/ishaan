---
name: Ishaan Bhalla portfolio
description: A living field of words for a voice AI engineer
colors:
  night: "#070b24"
  line: "#2c3a80"
  field: "#6f80cf"
  glow: "#5f7cff"
  mist: "#b9c4f2"
  ice: "#eef2ff"
  amber: "#ffb547"
typography:
  display:
    fontFamily: "Chakra Petch, Familjen Grotesk, sans-serif"
    fontSize: "clamp(3rem, 7vw, 6rem)"
    fontWeight: 600
    lineHeight: 1.02
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Chakra Petch, Familjen Grotesk, sans-serif"
    fontSize: "clamp(2.75rem, 6vw, 5.25rem)"
    fontWeight: 600
    lineHeight: 1.02
    letterSpacing: "-0.02em"
  headline-compact:
    fontFamily: "Chakra Petch, Familjen Grotesk, sans-serif"
    fontSize: "2.75rem"
    fontWeight: 600
    lineHeight: 1.02
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Chakra Petch, Familjen Grotesk, sans-serif"
    fontSize: "clamp(1.75rem, 3.2vw, 2.75rem)"
    fontWeight: 600
    lineHeight: 1.02
    letterSpacing: "-0.02em"
  email:
    fontFamily: "Familjen Grotesk, Helvetica Neue, sans-serif"
    fontSize: "clamp(1.4rem, 3vw, 2.5rem)"
    fontWeight: 600
    lineHeight: 1.5
    letterSpacing: "-0.02em"
  lead:
    fontFamily: "Familjen Grotesk, Helvetica Neue, sans-serif"
    fontSize: "clamp(1.25rem, 1.8vw, 1.5rem)"
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "0em"
  tagline:
    fontFamily: "Familjen Grotesk, Helvetica Neue, sans-serif"
    fontSize: "clamp(1.125rem, 1.7vw, 1.5rem)"
    fontWeight: 500
    lineHeight: 1.5
    letterSpacing: "0em"
  body:
    fontFamily: "Familjen Grotesk, Helvetica Neue, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 500
    lineHeight: 1.5
    letterSpacing: "0em"
rounded:
  input: "0.5rem"
  pill: "99px"
components:
  button:
    backgroundColor: "{colors.amber}"
    textColor: "{colors.night}"
    rounded: "{rounded.pill}"
    padding: "0.5rem 1.5rem"
  button-hover:
    backgroundColor: "{colors.ice}"
    textColor: "{colors.night}"
  input:
    backgroundColor: "{colors.night}"
    textColor: "{colors.ice}"
    rounded: "{rounded.input}"
    padding: "0.75rem 1rem"
---

# Design System: Ishaan Bhalla portfolio

## Overview

**Creative North Star: "The Living Conversation"**

The page is one conversation that never stops. One group of words lives behind the content. The same words orbit the name, then form a speaking ring, a page of text under a lens, the Earth, quiet rows, and wide orbits.

**Key Characteristics:**
- One group of words behind the whole page
- Scroll carries each word from one shape to the next
- Words come from the real work
- Large, quiet sans text on top

## Colors

A night blue ground with cool light and one warm voice. Tokens are in `src/app/globals.css`.

- **Night:** Page ground, nav, and text on amber.
- **Line:** Rules between jobs.
- **Field:** Input borders.
- **Glow:** Mid light in the field, scrollbar.
- **Mist:** Secondary text.
- **Ice:** Main text and the brightest letters.
- **Amber:** Buttons, email link, open jobs, the AI and voice words on the first screen, and the human voice in the field.

**The One Sky Rule.** Each scene has one cool color in the field: night blue (first screen, Experience), violet (Medha), forest green (Seeker), aurora blue (Footprint AI), dusk pink (Contact). Amber is the same in all scenes.

**The Quiet Field Rule.** The words bend softly near the pointer and settle in about a second. They do not bend behind text. No rain, flashes, click effects, or color trails.

**The Light Is Letters Rule.** All light in the background comes from glyphs. No gradients, glow shadows, or blur.

**The Amber Speaks Rule.** Amber marks a person, a key word, or an action: the human voice, the AI and voice words on the first screen, the match in the lens, the dusk line on the Earth, buttons, the email, and an open job. Nothing else is amber.

**The Same Words Rule.** A scene never fades out to show another scene. The words fly to the nearest free place in the next shape. They all turn in one direction, and some fly near while others fly far behind. Only reduced motion uses a fade.

## Typography

**Heading font:** Chakra Petch 600, for section, project, and company names. **Reading font:** Familjen Grotesk. **Field font:** Martian Mono, only inside the canvas.

- **Display:** The name.
- **Headline:** Section and project names.
- **Headline-Compact:** Project names on small screens.
- **Title:** Company names.
- **Email:** The email link.
- **Lead:** One short paragraph per section.
- **Tagline:** The line below the name.
- **Body:** All other text.

**The Real Words Rule.** The field shows only real words. Each orbit on the first screen is one part of a voice agent, from the name outward: listen, think, talk, do the work, test. The later scenes use the same words. No random characters.

## Layout

Project sections are 150svh high. The text stays in place while the scene forms: text at the left and scene at the right on wide screens, scene above text on small screens. Breakpoints: 860px and 520px.

A mouse wheel gives a glide (`src/components/SmoothScroll.tsx`). Trackpads and touch keep direct control. The shapes stay in place while their words change shape. One project text leaves while the next arrives, so the text side does not stay empty. On small screens the text changes in place, below the scene. All shapes also turn with each scroll movement. Reduced motion turns off the glide, the flight of the words, and the turn.

## Elevation & Depth

There are no shadows. Depth comes from the brightness of the letters.

## Shapes

Buttons are pills. Inputs have a small radius. The photo is square. Rules are 1px.

## Components

- **TextField:** signature component, a WebGL canvas in `src/components/field`. A section picks a scene with `data-scene`: 0 orbits, 1 speaking ring, 2 page of text with a lens, 3 Earth, 4 quiet rows, 5 wide orbits. `swarm.ts` gives each word a place in each shape. The idea comes from github.com/ishaan000/reflow. `flow.ts` bends the words near the pointer. `data-calm` marks the block that the first scene keeps clear. Without WebGL, the page shows the plain night ground.
- **Nav:** fixed night bar with section links and the Book a call button, which opens the call window.
- **Call window:** a native `dialog` with the site's own calendar. Open days are line blue, the chosen day is amber, and closed days have no fill. It fills the screen on phones. `/api/call` reads times from Calendly and sends bookings to it. If that fails, the window shows Calendly's own calendar.
- **Button:** amber pill. Hover changes it to ice. Focus shows a 3px outline.
- **Job row:** native `details`. The company name is amber when the row is open.
- **Input:** night field with a 1px border and a visible label.

## Do's and Don'ts

### Do:
- **Do** give each new project its own scene that shows what the product does.
- **Do** keep the field almost dark behind long text.
- **Do** show a still field when the visitor prefers reduced motion.

### Don't:
- **Don't** use Martian Mono for reading text.
- **Don't** put a card behind text to fix contrast. Make the field darker.
- **Don't** use em dashes in copy.
