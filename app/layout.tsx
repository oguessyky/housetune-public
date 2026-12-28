import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import "./globals.css";
import "./neon.css";
import "./ocean.css";
import "./pastel.css";
import "./starlight.css";
import "./galaxy.css";
import "./party.css";

export const metadata: Metadata = { title: "Housetune", description: "Your own music, with lyrics that follow it.",
  icons: { icon: [{ url: "/favicon.ico", sizes: "48x48" }, { url: "/icon.svg", type: "image/svg+xml" }], apple: "/apple-touch-icon.png" } };
export const viewport: Viewport = { colorScheme: "light dark", themeColor: [
  { media: "(prefers-color-scheme: light)", color: "oklch(0.965 0.0156 208)" },
  { media: "(prefers-color-scheme: dark)", color: "oklch(0.17 0.0325 208)" }] };

// before anything is drawn, so the page never flashes another theme first. lib/theme.ts (dressOf) says the same: the ocean, as the device is, until somebody chooses (D176).
const THEME = 'var t,c;try{t=localStorage.getItem("theme");c=localStorage.getItem("tone")}catch(e){}if(!/^(cold|ocean|violet|neon|pastel|warm|starlight|galaxy)$/.test(c))c=t="";if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";var d=document.documentElement.dataset;d.theme=/^(neon|starlight|galaxy)$/.test(c)?"dark":c==="pastel"?"light":t;if(c!=="cold")d.tone=c||"ocean"';

export default async function Layout({ children }: { children: React.ReactNode }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: THEME }} /></head>
      <body>{children}</body>
    </html>
  );
}
