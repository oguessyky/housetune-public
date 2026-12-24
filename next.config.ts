import { readFileSync } from "node:fs";
import type { NextConfig } from "next";
import { SIDE, extensionsOf } from "./lib/side.ts";

const config: NextConfig = {
  output: "standalone",
  // written into what is built, so the other side's parts are left out. Which version it is, is the admin's to know: the other side is on the internet
  env: { HOUSETUNE_SIDE: SIDE, HOUSETUNE_VERSION: SIDE === "admin" ? JSON.parse(readFileSync("package.json", "utf8")).version : "" },
  pageExtensions: extensionsOf(SIDE),
  poweredByHeader: false,
  // what scripts may run is said in proxy.ts, with a word that is new for each page
  headers: async () => [{
    source: "/:path*",
    headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
      { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
    ],
  }],
};

export default config;
