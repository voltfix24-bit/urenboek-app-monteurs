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
      // Gecontroleerd bijwerken: een nieuwe versie wacht tot de app (src/lib/appUpdate.ts) hem activeert.
      // Die module is ook de enige die de service worker registreert.
      registerType: "prompt",
      injectRegister: null,
      devOptions: {
        enabled: false,
      },
      workbox: {
        navigateFallbackDenylist: [/^\/~oauth/],
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        // Geen runtime-caching: antwoorden van de server (planning, uren, profielen) komen nooit in een
        // gedeelde cache. De offline-planning staat per account in src/lib/planningCache.ts.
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
