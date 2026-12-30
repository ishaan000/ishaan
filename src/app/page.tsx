import Image from "next/image";
import { Assistant } from "@/components/Assistant";
import { CallDialog } from "@/components/CallDialog";
import { ContactForm } from "@/components/ContactForm";
import { SmoothScroll } from "@/components/SmoothScroll";
import { TextField } from "@/components/field/TextField";
import {
  ASSISTANT, CALL, education, EMAIL, experience, footprint, GITHUB, LINKEDIN, type Project, seeker, skills, SOURCE,
} from "@/lib/content";

const projects: { id: string; scene: number; project: Project }[] = [
  // The menu goes to the first project, so its address has the name in the menu.
  { id: "projects", scene: 2, project: seeker },
  { id: "footprint", scene: 3, project: footprint },
];

const external = { target: "_blank", rel: "noopener noreferrer" };

export default function Home() {
  return (
    <div id="top">
      <SmoothScroll />
      <TextField />
      <nav className="nav" aria-label="Main">
        <a className="home" href="#top">Ishaan Bhalla</a>
        <a className="wide" href="#viki">{ASSISTANT.name}</a>
        <a href="#projects">Projects</a>
        <a className="last" href="#experience">Experience</a>
        <a className="wide" href="#about">About</a>
        <a className="wide" href="#contact">Contact</a>
        <a className="button" href={CALL} {...external} data-book>Book a call</a>
      </nav>

      <header className="hero" data-scene={0}>
        <div data-calm>
          <h1>Ishaan Bhalla</h1>
          <p>I build AI agents that talk, listen, and get work done.</p>
        </div>
      </header>

      <main>
        <section className="project" id="viki" data-scene={1}>
          <Assistant />
        </section>
        {projects.map(({ id, scene, project }, i) => (
          <section className="project" id={id} key={id} data-scene={scene}>
            <div>
              {i === 0 && <h2>Projects</h2>}
              <h3>{project.title}</h3>
              <p className="lead">{project.about}</p>
              <p className="dim">{project.tech.join(", ")}</p>
              <p className="links">
                {project.demo && (
                  <a className="button" href={project.demo} {...external}>Try {project.title}</a>
                )}
                <a className={project.demo ? "text-link" : "button"} href={project.source} {...external}>
                  {project.demo ? `${project.title} source code` : `Read the ${project.title} code`}
                </a>
              </p>
            </div>
          </section>
        ))}

        <section className="section" id="experience" data-scene={4}>
          <h2>Experience</h2>
          <div className="jobs">
            {experience.map((job, i) => (
              <details key={job.company} open={i < 2}>
                <summary>
                  <h3>{job.company}</h3>
                  <span>{job.role}</span>
                  <span className="dim">{job.period}</span>
                </summary>
                <ul>
                  {job.points.map((point) => <li key={point}>{point}</li>)}
                </ul>
              </details>
            ))}
          </div>
        </section>

        <section className="section about" id="about">
          <Image
            src="/profile.jpeg"
            alt="Ishaan Bhalla in San Francisco at dusk, with the city lights behind"
            width={800}
            height={800}
            sizes="(max-width: 860px) 100vw, 40vw"
          />
          <div>
            <h2>I am usually the first engineer.</h2>
            <p className="lead">
              I take AI products from the first architecture decision to systems that real people use
              every day. I build best close to the problem and the people it affects.
            </p>
            <ul className="schools">
              {education.map((item) => (
                <li key={item.degree}>
                  {item.degree}
                  <span className="dim">{item.school}, {item.years}</span>
                </li>
              ))}
            </ul>
          </div>
          <dl className="skills">
            {skills.map(({ group, items }) => (
              <div key={group}>
                <dt>{group}</dt>
                <dd className="dim">{items.join(", ")}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="section contact" id="contact" data-scene={5}>
          <div>
            <h2>Say hello.</h2>
            <p className="lead">
              You will reach me, not an agent. Hiring, a freelance partnership, or a chat: I would love to hear from you.
            </p>
            <a className="button book" href={CALL} {...external} data-book>Book a call</a>
            <a className="email" href={`mailto:${EMAIL}`}>{EMAIL}</a>
            <p className="links">
              <a className="text-link" href={LINKEDIN} {...external}>LinkedIn</a>
              <a className="text-link" href={GITHUB} {...external}>GitHub</a>
            </p>
          </div>
          <ContactForm />
          <footer>
            <span>© {new Date().getFullYear()} Ishaan Bhalla, San Francisco</span>
            <a className="text-link" href={SOURCE} {...external}>Source code of this site</a>
            <a className="text-link" href="#top">Back to top</a>
            <p className="dim">
              {ASSISTANT.name} is an AI. ElevenLabs and its AI providers process your call with her. The transcript stays for 30 days. The audio is not kept.
            </p>
          </footer>
        </section>
      </main>
      <CallDialog />
    </div>
  );
}
