import type { Metadata } from "next";
import { Fraunces, Hanken_Grotesk, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { Nav } from "@/components/Nav";

const display = Fraunces({
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
  variable: "--font-display",
  display: "swap",
});
const sans = Hanken_Grotesk({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});
const mono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "VeritasSepsis — Explainable Sepsis Early-Warning & Cross-Hospital Trust",
  description:
    "Predicts sepsis 6 hours early, explains every alert, and proves whether the model can be trusted when it moves to another hospital.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable} ${mono.variable}`}>
      <body className="grain min-h-screen">
        <div className="relative z-[2]">
          <Nav />
          <main>{children}</main>
          <Footer />
        </div>
      </body>
    </html>
  );
}

function Footer() {
  return (
    <footer className="mx-auto mt-24 max-w-7xl px-6 pb-12">
      <div className="hairline pt-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <p className="font-mono text-[10.5px] uppercase tracking-[0.2em] text-bone-faint">
          VeritasSepsis · TICTA 2026 · Decision support — not a diagnosis
        </p>
        <p className="font-mono text-[10.5px] uppercase tracking-[0.2em] text-bone-faint">
          MIMIC-IV ↔ eICU · Synthetic demonstration data · No real patient records
        </p>
      </div>
    </footer>
  );
}
