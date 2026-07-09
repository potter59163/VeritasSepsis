import type { Metadata } from "next";
import { Kanit, Noto_Sans_Thai, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { Nav } from "@/components/Nav";
import { BackendProvider } from "@/components/backend";
import { LanguageProvider } from "@/lib/i18n";
import { Footer } from "@/components/Footer";

const display = Kanit({
  subsets: ["latin", "thai"],
  weight: ["500", "600", "700"],
  variable: "--font-display",
  display: "swap",
});
const sans = Noto_Sans_Thai({
  subsets: ["latin", "thai"],
  weight: ["400", "500", "600", "700"],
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
  title: "VeritasSepsis: เช็กความเสี่ยง sepsis ล่วงหน้า 6 ชั่วโมง",
  description:
    "กรอกอาการคนไข้ กดปุ่มเดียว รู้ความเสี่ยง sepsis ล่วงหน้า 6 ชั่วโมง พร้อมเหตุผลที่เข้าใจง่าย",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable} ${mono.variable}`}>
      <body className="min-h-screen bg-cream text-bone font-sans">
        <LanguageProvider>
          <BackendProvider>
            <div className="relative">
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
