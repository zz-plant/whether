import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Whether",
    short_name: "Whether",
    description: "Weekly operating guidance for startup leaders: when to pause or restart hiring, spending and fundraising.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#eef1f6",
    theme_color: "#eef1f6",
    categories: ["business", "finance", "productivity"],
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Weekly Brief",
        short_name: "Brief",
        description: "Open this week's brief.",
        url: "/",
      },
      {
        name: "Plan",
        short_name: "Plan",
        description: "Set pause and restart rules for your own plan.",
        url: "/operate",
      },
      {
        name: "Evidence",
        short_name: "Evidence",
        description: "Open the evidence behind this week's guidance.",
        url: "/signals",
      },
    ],
  };
}
