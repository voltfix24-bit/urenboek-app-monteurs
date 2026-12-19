import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import { VitePWA } from "vite-plugin-pwa";
import { readFileSync } from "fs";

const pkg = JSON.parse(
  readFileSync(path.resolve(__dirname, "package.json"), "utf-8")
);

// Auto-bump: gebruik basisversie uit package.json (major.minor) en hang
// een datum-gebaseerd build-nummer eraan vast. Zo hoef je package.json
// nooit handmatig bij te werken — elke build krijgt automatisch een
// uniek, oplopend versienummer.
const baseVersion = (pkg.version || "1.0.0").split(".").slice(0, 2).join(".");
const now = new Date();
const yy = String(now.getFullYear()).slice(2);
const mm = String(now.getMonth() + 1).padStart(2, "0");
const dd = String(now.getDate()).padStart(2, "0");
const hh = String(now.getHours()).padStart(2, "0");
const mi = String(now.getMinutes()).padStart(2, "0");
const buildNumber = `${yy}${mm}${dd}.${hh}${mi}`;
const APP_VERSION = `${baseVersion}.${buildNumber}`;
const BUILD_DATE = `${now.getFullYear()}-${mm}-${dd}`;

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  define: {
    __APP_VERSION__: JSON.stringify(APP_VERSION),
    __BUILD_DATE__: JSON.stringify(BUILD_DATE),
  },
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [
    react(),
    mode === "development" && componentTagger(),
    VitePWA({
      registerType: "autoUpdate",
      devOptions: {
        enabled: false,
      },
      workbox: {
        navigateFallbackDenylist: [/^\/~oauth/],
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: /\/rest\/v1\/planning/,
            handler: "StaleWhileRevalidate",
            options: {
              cacheName: "planning-cache",
              expiration: { maxEntries: 50, maxAgeSeconds: 60 * 60 },
            },
          },
          {
            urlPattern: /\/rest\/v1\/projects/,
            handler: "StaleWhileRevalidate",
            options: {
              cacheName: "projects-cache",
              expiration: { maxEntries: 50, maxAgeSeconds: 60 * 60 },
            },
          },
          {
            urlPattern: /\/rest\/v1\/profiles/,
            handler: "StaleWhileRevalidate",
            options: {
              cacheName: "profiles-cache",
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 },
            },
          },
          {
            urlPattern: /\/rest\/v1\/uren_boekingen/,
            handler: "NetworkFirst",
            options: {
              cacheName: "uren-cache",
              expiration: { maxEntries: 100, maxAgeSeconds: 24 * 60 * 60 },
              networkTimeoutSeconds: 5,
            },
          },
          {
            urlPattern: /\/rest\/v1\/beschikbaarheid/,
            handler: "StaleWhileRevalidate",
            options: {
              cacheName: "beschikbaarheid-cache",
              expiration: { maxEntries: 50, maxAgeSeconds: 60 * 60 },
            },
          },
        ],
      },
      manifest: {
        name: "TerreVolt Werkboek",
        short_name: "TerreVolt",
        description: "Bekijk je planning en vul per klus je uren of aantallen in.",
        theme_color: "#030e20",
        background_color: "#030e20",
        display: "standalone",
        orientation: "portrait",
        start_url: "/",
        scope: "/",
        lang: "nl",
        icons: [
          {
            src: "/app-icon-192.png?v=3",
            sizes: "192x192",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/app-icon-512.png?v=3",
            sizes: "512x512",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/app-icon-maskable-512.png?v=3",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
        shortcuts: [
          {
            name: "Uren boeken",
            url: "/",
            description: "Snel uren boeken",
          },
          {
            name: "Mijn planning",
            url: "/planning",
            description: "Bekijk je planning",
          },
        ],
      },
    }),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    dedupe: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime", "@tanstack/react-query", "@tanstack/query-core"],
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          "vendor-react": ["react", "react-dom", "react-router-dom"],
          "vendor-supabase": ["@supabase/supabase-js"],
          "vendor-ui": ["lucide-react", "sonner"],
          "vendor-pdf": ["jspdf", "jspdf-autotable"],
          "vendor-dates": ["date-fns"],
        },
      },
    },
  },
}));
