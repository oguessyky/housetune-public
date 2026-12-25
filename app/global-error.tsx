"use client";
import "./globals.css";
import "./neon.css";
import "./ocean.css";
import "./pastel.css";
import "./starlight.css";
import "./galaxy.css";
import "./party.css";
import { Adrift } from "../components/Adrift.tsx";

/** For when app/layout.tsx itself broke: this stands in its place, so it is a whole page and brings the designs. */
export default function AllBroken({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><title>Housetune</title><meta name="viewport" content="width=device-width, initial-scale=1" /></head>
      <body><Adrift why="broken" onRetry={retry} /></body>
    </html>
  );
}
