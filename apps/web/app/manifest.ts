import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Goal Planner",
    short_name: "Goal Planner",
    description: "Goals, tasks, habits and events in one planner.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    // Mirrors --gp-bg / --gp-accent in globals.css (the manifest can't read CSS).
    background_color: "#0a0604",
    theme_color: "#0a0604",
    categories: ["productivity", "lifestyle"],
    icons: [
      { src: "/icons/192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Hoy", url: "/" },
      { name: "Calendario", url: "/calendar" },
    ],
  };
}
