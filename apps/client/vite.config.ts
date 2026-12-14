import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icon.svg"],
      manifest: {
        name: "Angle Mort",
        short_name: "Angle Mort",
        description: "Jeu de déduction en temps réel pour 2 à 8 joueurs.",
        lang: "fr",
        theme_color: "#0B1020",
        background_color: "#0B1020",
        display: "standalone",
        orientation: "portrait",
        start_url: "/",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
          { src: "icon.svg", sizes: "any", type: "image/svg+xml" },
        ],
      },
      workbox: { navigateFallbackDenylist: [/^\/health/] },
    }),
  ],
  server: { host: true, port: 5173 },
});
