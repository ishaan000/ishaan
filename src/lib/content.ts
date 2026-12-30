export const EMAIL = "ibhalla1998@gmail.com";
export const CALL = "https://calendly.com/ibhalla1998/lets-talk-about-your-app";
export const GITHUB = "https://github.com/ishaan000";
export const LINKEDIN = "https://linkedin.com/in/ishaan-bhalla";
export const SOURCE = "https://github.com/ishaan000/ishaan";

export const experience = [
  {
    company: "Preveta",
    role: "Product Engineer",
    period: "May 2026 to now",
    points: [
      "I am building Agent Kate, a voice agent that calls oncology, urology, and GI patients. In this work, a missed follow-up can cost a life.",
      "I shipped the integration that puts Kate's call summaries and messages into the patient's chart. It was our first agent to work end to end with a health record system.",
      "I built the tests that Kate takes before a release: automated Hamming.ai calls in English and Spanish. Langfuse traces show the cost of each call.",
      "I tune how Kate listens and speaks, so a call keeps going when a patient interrupts or the room is noisy.",
    ],
  },
  {
    company: "Paratus Health",
    role: "Founding Engineer, YC W25",
    period: "July 2025 to April 2026",
    points: [
      "I was the whole engineering team from day one.",
      "I architected the voice platform with LiveKit, Twilio SIP trunking, and multiple voice providers for sub-500ms responses. It handled about 10K patient calls a day across 35+ clinics, including a pediatric after-hours system.",
      "I used AI to improve the agents: client feedback from Granola into Claude Code over MCP, prompt versions in Langfuse, simulated tests in Hamming.ai. New client onboarding went from days to hours.",
    ],
  },
  {
    company: "Cognovi",
    role: "Founding Engineer",
    period: "July 2024 to June 2025",
    points: [
      "I designed an agentic system that improved how a mental health AI interpreted and responded to emotional content in journaling.",
      "I built a custom evaluation framework for emotional tone and helpfulness, beyond accuracy.",
      "I led full-stack development in Next.js, Express, and OpenAI, and containerized the app for AWS. Dev time dropped by half.",
    ],
  },
  {
    company: "Albert Invent",
    role: "Full Stack Data Engineer",
    period: "October 2023 to July 2024",
    points: [
      "I partnered with the CTO to build Maya, a shared frontend framework in web components and vanilla JS. It cut dev time in half across a distributed team.",
      "I built backend services in Go and optimized data pipelines with Ray and S3, with fewer processing errors and faster retrieval across Postgres and DynamoDB.",
    ],
  },
  {
    company: "SWAY",
    role: "Full Stack Engineer",
    period: "September 2022 to October 2023",
    points: [
      "I joined early and worked with the CEO on the technical foundation: database schema, modular components, and a cohesive frontend.",
      "I optimized key flows in React, TypeScript, and GraphQL. Performance improved by 40% and query times dropped.",
    ],
  },
  {
    company: "Virtusa",
    role: "Data Engineer",
    period: "May 2019 to August 2021",
    points: [
      "I designed Spark ETL flows and Kafka queues that handled 2x more load for the ML teams.",
      "I restructured the AWS stack for real-time workflows, with faster ingestion and more reliable model training.",
    ],
  },
];

export const education = [
  { degree: "MS, Software Engineering", school: "San Jose State University", years: "2021 to 2023" },
];

export const skills = [
  { group: "Languages", items: ["English (to AI agents)", "Python", "TypeScript / JavaScript", "Go", "C++"] },
  { group: "AI and voice", items: ["Claude API", "OpenAI API", "OpenAI Realtime API", "LangChain", "Langfuse", "LiveKit", "Retell AI", "ElevenLabs", "Cartesia", "Hamming.ai"] },
  { group: "AI engineering", items: ["LLM orchestration", "Prompt engineering", "LLM-as-judge evals", "Agent design", "Voice pipeline architecture", "Voice agent regression tests", "MCP", "Claude Code skills"] },
  { group: "Frontend", items: ["React", "Next.js", "Tailwind CSS", "Material-UI"] },
  { group: "Backend", items: ["Nest.js", "Node.js", "Express", "FastAPI", "GraphQL", "WebSockets"] },
  { group: "Integrations", items: ["Twilio (SIP trunking)", "Vonage (SMS)", "SendGrid (email)", "Playwright (RPA)", "Health records (EHR)"] },
  { group: "Databases", items: ["PostgreSQL", "DynamoDB", "MySQL", "Supabase", "MongoDB"] },
  { group: "Cloud", items: ["AWS (EC2, S3, Lambda)", "Docker", "Kubernetes", "Terraform", "GitHub Actions", "CI/CD"] },
];

export interface Project {
  title: string;
  kind: string;
  about: string;
  tech: string[];
  demo?: string;
  source: string;
}

export const medha: Project = {
  title: "Medha",
  kind: "AI voice agent",
  about: "Talk to Medha instead of reading my resume. It answers questions about my experience and performs tasks.",
  tech: ["Next.js", "ElevenLabs", "TypeScript", "Tailwind CSS"],
  demo: "https://agentic-assistant.vercel.app/",
  source: "https://github.com/ishaan000/agentic-assistant",
};

export const seeker: Project = {
  title: "Seeker",
  kind: "AI job search assistant",
  about: "AI agents for the slow parts of a job search. They find the roles and help with the outreach.",
  tech: ["TypeScript", "Flask", "OpenAI", "Google Search API", "NoSQL"],
  source: "https://github.com/ishaan000/Seeker",
};

export const footprint: Project = {
  title: "Footprint AI",
  kind: "AI climate action coach",
  about: "It tracks your carbon footprint, then tells you what to change.",
  tech: ["Next.js", "TypeScript", "Perplexity Sonar API", "PostgreSQL", "Redis", "Docker"],
  demo: "https://footprint-ai.vercel.app/",
  source: "https://github.com/ishaan000/footprint-ai",
};

/**
 * The voice agent that visitors talk to. scripts/assistant.mjs updates it, so run
 * `npm run assistant` after a change here. The id is public. The API key is not.
 */
export const ASSISTANT = { name: "Viki", id: "agent_3701mb30d9xbej4bj3cyn4m4gg57" };
