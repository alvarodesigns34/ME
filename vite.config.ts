import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig(({ mode }) => {
  const base = mode === "production" ? "/ME/" : "/";

  return {
    base,
    plugins: [
      react(),
      VitePWA({
        registerType: "prompt",
        includeAssets: [
          "icons/icon.svg",
          "icons/apple-touch-icon.png",
          "icons/icon-192.png",
          "icons/icon-512.png",
          "offline.html",
        ],
        manifest: {
          id: base,
          name: "ME — Sistema Operativo Personal",
          short_name: "ME",
          description:
            "Espacio personal para ideas, proyectos, tareas, objetivos, finanzas y actividad.",
          lang: "es",
          start_url: base,
          scope: base,
          display: "standalone",
          orientation: "portrait-primary",
          background_color: "#090B10",
          theme_color: "#090B10",
          categories: ["productivity", "finance", "lifestyle"],
          icons: [
            {
              src: "icons/icon-192.png",
              sizes: "192x192",
              type: "image/png",
              purpose: "any",
            },
            {
              src: "icons/icon-512.png",
              sizes: "512x512",
              type: "image/png",
              purpose: "any maskable",
            },
            {
              src: "icons/icon.svg",
              sizes: "any",
              type: "image/svg+xml",
            },
          ],
        },
        workbox: {
          globPatterns: ["**/*.{js,css,html,svg,png,ico,woff2}"],
          navigateFallback: `${base}index.html`,
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/.*\.supabase\.co\/rest\/v1\/.*/i,
              handler: "NetworkOnly",
            },
            {
              urlPattern: /^https:\/\/.*\.supabase\.co\/functions\/v1\/.*/i,
              handler: "NetworkOnly",
            },
            {
              urlPattern: /^https:\/\/.*\.supabase\.co\/auth\/v1\/.*/i,
              handler: "NetworkOnly",
            },
          ],
        },
      }),
    ],
    build: {
      sourcemap: false,
      target: "es2022",
      rollupOptions: {
        output: {
          manualChunks: {
            supabase: ["@supabase/supabase-js"],
            icons: ["lucide-react"],
          },
        },
      },
    },
  };
});
