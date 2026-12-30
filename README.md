# Ishaan Bhalla: portfolio

My portfolio site: [ishaan-pi.vercel.app](https://ishaan-pi.vercel.app).

- **One moving field of words.** A single WebGL scene runs through the whole page and changes its shape as you scroll.
- **Viki, a voice agent.** She answers questions about my work and books a call with me.
- **A calendar on the page.** It reads open times from Calendly and books the call without leaving the site.

## Built with

- [Next.js](https://nextjs.org), React and TypeScript
- [Tailwind CSS](https://tailwindcss.com) and CSS scroll-driven animations
- WebGL for the words, [Lenis](https://lenis.dev) for the scroll
- [ElevenLabs Agents](https://elevenlabs.io/docs/eleven-agents/overview) for Viki
- [Calendly API](https://developer.calendly.com) for bookings, Nodemailer for the contact form

## Run it

You need Node.js 22 or newer.

```bash
git clone https://github.com/ishaan000/ishaan.git
cd ishaan
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Keys

The page opens without keys. Each key turns on one feature. Put them in a `.env` file, which git ignores.

| Name | Used for | Without it |
| --- | --- | --- |
| `CALENDLY_TOKEN` | Open times and bookings | The window shows Calendly's own calendar |
| `ELEVENLABS_API_KEY` | Calls with Viki | The page says that Viki is not available |
| `EMAIL_USER`, `EMAIL_PASSWORD` | Contact form | The form shows an error and the email address |

## Where things are

| Path | What it holds |
| --- | --- |
| `src/lib/content.ts` | Experience, skills, projects and links |
| `src/app/page.tsx` | The sections of the page |
| `src/components/field/` | The moving words |
| `src/components/Assistant.tsx` | The call with Viki |
| `src/components/CallDialog.tsx` | The calendar and the booking form |
| `scripts/assistant.mjs` | Viki's voice, instructions and tools |
| `src/app/api/` | Server routes for the contact form, bookings and Viki |

## Change Viki

Edit `scripts/assistant.mjs` or `src/lib/content.ts`, then run:

```bash
npm run assistant
```

This updates the live agent in ElevenLabs at once, also for the production site. To use the code with your own account, clear the `id` of `ASSISTANT` in `src/lib/content.ts`. The command then creates a new agent and prints its id, which goes back into that file.

## Deploy

Vercel builds each push to a branch as a preview, and each merge to `main` as production. Add the keys in the Vercel project settings.
