import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { isChunkLoadError, tryAutoRecoverChunkError } from "./lib/chunkRecovery";
import { heeftOpenInvoer } from "./lib/veiligMoment";
import { appUpdate } from "./lib/appUpdateApp";

// Herstel automatisch bij een verouderde PWA-/chunk-versie na een update,
// maar herlaad nooit vanzelf terwijl er invoer of een venster open staat: dan kiest de gebruiker zelf.
window.addEventListener("vite:preloadError", (event) => {
  const preloadEvent = event as Event & { payload?: unknown };
  const fout = preloadEvent.payload ?? new Error("Failed to fetch dynamically imported module");
  if (isChunkLoadError(fout) && heeftOpenInvoer()) {
    appUpdate.meldHerladenNodig();
    return;
  }
  if (tryAutoRecoverChunkError(fout)) event.preventDefault();
});

// Theme initialization — ondersteunt: "dark" (default), "emerald" (licht), "system"
const saved = localStorage.getItem("terrevolt_theme") || "emerald";
const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
let themeToApply: string | null = null;
if (saved === "emerald") themeToApply = "emerald";
else if (saved === "dark") themeToApply = "dark";
else if (saved === "system") themeToApply = prefersDark ? "dark" : "emerald";
else themeToApply = "emerald";
document.documentElement.dataset.theme = themeToApply;

// De service worker wordt alleen geregistreerd door de update-beheerder (src/lib/appUpdate.ts),
// die hem in voorvertoning, ontwikkeling en iframes juist weghaalt.

createRoot(document.getElementById("root")!).render(<App />);
