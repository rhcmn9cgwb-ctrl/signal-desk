import type { Metadata, Viewport } from "next";
import { LocaleProvider } from "@/lib/i18n/provider";
import "./globals.css";

export const metadata: Metadata = {
  title: "Signal Desk · US-Aktien Kauf-/Verkauf-Signale",
  description:
    "Regelbasierte technische und fundamentale Signale für US-Aktien mit TradingView- und Overlay-Charts. Recherchewerkzeug, keine Anlageberatung.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#0B0E11",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de" className="dark">
      <body className="min-h-screen bg-base font-sans text-ink antialiased">
        <LocaleProvider>{children}</LocaleProvider>
      </body>
    </html>
  );
}
