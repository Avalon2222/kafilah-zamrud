import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { LangProvider } from "@/components/LangProvider";
import { site } from "@/data/site";
import "./globals.css";
import "./film.css";
import "./sections.css";

const sans = localFont({ src: "../fonts/dm-sans.woff2", variable: "--font-sans", weight: "300 700", display: "swap" });
const display = localFont({
  src: [
    { path: "../fonts/fraunces.woff2", weight: "300 700", style: "normal" },
    { path: "../fonts/fraunces-italic.woff2", weight: "300 700", style: "italic" },
  ],
  variable: "--font-display",
  display: "swap",
});
const mono = localFont({
  src: [
    { path: "../fonts/dm-mono-400.woff2", weight: "400" },
    { path: "../fonts/dm-mono-500.woff2", weight: "500" },
  ],
  variable: "--font-mono",
  display: "swap",
});
const arabic = localFont({ src: "../fonts/amiri-talbiyah.woff2", variable: "--font-arabic", weight: "400", display: "swap" });

const url =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");
const title = `${site.name} · Umrah & Haji Khusus`;
const description =
  "Proyek konsep website travel umrah dan haji: perjalanan dari kantor sampai Masjidil Haram yang bergerak mengikuti scroll, paket dan jadwal keberangkatan, kalkulator biaya, panduan manasik, pelacakan pendaftaran, dan asisten tanya jawab. Nama dan data di dalamnya hanya contoh.";

export const metadata: Metadata = {
  metadataBase: new URL(url),
  title: { default: title, template: `%s · ${site.name}` },
  description,
  applicationName: site.name,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: site.name,
    title,
    description,
    url: "/",
    locale: "id_ID",
    alternateLocale: ["en_US"],
    images: [{ url: "/og.jpg", width: 1200, height: 630, alt: title }],
  },
  twitter: { card: "summary_large_image", title, description, images: ["/og.jpg"] },
  // Selama masih demo, mesin pencari diminta tidak mengindeks.
  robots: site.official ? { index: true, follow: true } : { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#06110d", width: "device-width", initialScale: 1, colorScheme: "dark" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id" data-concept={site.official ? undefined : ""} className={`${sans.variable} ${display.variable} ${mono.variable} ${arabic.variable}`}>
      <body>
        <LangProvider>
          <a className="skip" href="#isi">
            Lewati ke isi
          </a>
          {children}
        </LangProvider>
      </body>
    </html>
  );
}
