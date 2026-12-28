import type { MetadataRoute } from "next";

import { APP_NAME } from "@musicpro/shared";

/**
 * Web App Manifest — install «MusicPro School» da Chrome/Edge (PC segreteria).
 * start_url /admin: stesso entry point dei collegamenti --app esistenti.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: APP_NAME,
    short_name: "School",
    description: "Pannello MusicPro School — segreteria, associati, sale e lezioni.",
    start_url: "/admin",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "browser"],
    orientation: "any",
    background_color: "#fafafa",
    theme_color: "#1e3a5f",
    lang: "it",
    icons: [
      {
        src: "/app-landing/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/app-landing/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/app-landing/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}