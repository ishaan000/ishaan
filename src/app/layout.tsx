import type { Metadata, Viewport } from "next";
import { Familjen_Grotesk, Martian_Mono } from "next/font/google";
import "./globals.css";

const familjen = Familjen_Grotesk({ subsets: ["latin"], variable: "--font-familjen" });
const martian = Martian_Mono({ subsets: ["latin"], variable: "--font-martian" });

const title = "Ishaan Bhalla | Voice AI and agentic systems";
const description =
  "Full-stack engineer in San Francisco. I build AI products end to end, usually as the first engineer.";

export const metadata: Metadata = {
  title,
  description,
  openGraph: {
    title,
    description,
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "Ishaan Bhalla, inside a voice wave made of words" }],
  },
};

export const viewport: Viewport = { themeColor: "#070b24" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${familjen.variable} ${martian.variable}`}>
      <body>{children}</body>
    </html>
  );
}
