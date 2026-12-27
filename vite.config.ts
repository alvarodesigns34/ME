import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig(({ mode }) => {
  const base = mode === "production" ? "/ME/" : "/";

  return {
    base,
    plugins: [
      react(),
      {
        name: "me-production-csp",
        transformIndexHtml(html) {
          if (mode !== "production") return html;
          const csp =
            "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self' https://*.supabase.co wss://*.supabase.co; font-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self';";
          return html.replace(
            "<head>",
            `<head>\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />`,
          );
        },
      },
      VitePWA({
        registerType: "prompt",
        includeAssets: [
          "icons/icon.svg",
          "icons/apple-touch-icon.png",
          "icons/icon-192.png",
          "icons/icon-512.png",
          "theme-init.js",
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
          background_color: "#05070c",
          theme_color: "#05070c",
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
              purpose: "any",
            },
            {
              src: "icons/icon-512.png",
              sizes: "512x512",
              type: "image/png",
              purpose: "maskable",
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
            {
              urlPattern: /^https:\/\/.*\.supabase\.co\/storage\/v1\/.*/i,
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
