import type { Metadata, Viewport } from "next";
import { Archivo, Noto_Sans_Arabic, Noto_Sans_Devanagari } from "next/font/google";
import type { ReactNode } from "react";
import { BRAND } from "@/lib/brand";
import { getAppUrl } from "@/lib/env";
import "./globals.css";

const archivo = Archivo({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-archivo",
  display: "swap",
});

// Arabic, Urdu and Hindi text falls back to these (see --font-sans in globals.css).
const arabic = Noto_Sans_Arabic({ subsets: ["arabic"], variable: "--font-arabic", display: "swap" });
const devanagari = Noto_Sans_Devanagari({ subsets: ["devanagari"], variable: "--font-devanagari", display: "swap" });

const TITLE = `${BRAND.name}: AI receptionist for barbershops`;
const DESCRIPTION =
  "An AI receptionist for independent barbershops. It answers customer questions about prices, services and opening times on your website, and sends them to your booking page. Try the live demo.";

export const metadata: Metadata = {
  metadataBase: new URL(getAppUrl()),
  title: { default: TITLE, template: `%s | ${BRAND.name}` },
  description: DESCRIPTION,
  applicationName: BRAND.name,
  keywords: ["AI receptionist for barbershops", "barbershop AI receptionist", "AI receptionist Saudi Arabia", "automated barbershop enquiries"],
  openGraph: {
    type: "website",
    locale: "en_GB",
    siteName: BRAND.name,
    title: TITLE,
    description: DESCRIPTION,
    url: "/",
    images: [{ url: "/brand/og.png", width: 1200, height: 630, alt: `${BRAND.name}: the front desk that answers while you cut` }],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: ["/brand/og.png"],
  },
};

export const viewport: Viewport = {
  themeColor: "#0d0d0e",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-GB" className={`${archivo.variable} ${arabic.variable} ${devanagari.variable}`}>
      <body className="min-h-dvh bg-ink font-sans text-chalk antialiased">{children}</body>
    </html>
  );
}
