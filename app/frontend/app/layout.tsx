import type { Metadata } from "next";
import { Fraunces, Hanken_Grotesk, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { Nav } from "@/components/Nav";
import { BackendProvider } from "@/components/backend";
import { LanguageProvider } from "@/lib/i18n";
import { Footer } from "@/components/Footer";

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
    <html className={`${display.variable} ${sans.variable} ${mono.variable}`}>
      <body className="grain min-h-screen">
        <LanguageProvider>
          <BackendProvider>
            <div className="relative z-[2]">
              <Nav />
              <main>{children}</main>
              <Footer />
            </div>
          </BackendProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
