import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import type { ReactNode } from "react";
import { BRAND } from "@/lib/brand";
import "./globals.css";

const archivo = Archivo({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-archivo",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: `${BRAND.name}: AI receptionist for barbershops`, template: `%s | ${BRAND.name}` },
  description: "Answers customer questions about prices, opening times and booking, and hands anything tricky to you.",
};

export const viewport: Viewport = {
  themeColor: "#0d0d0e",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-GB" className={archivo.variable}>
      <body className="min-h-dvh bg-ink font-sans text-chalk antialiased">{children}</body>
    </html>
  );
}
