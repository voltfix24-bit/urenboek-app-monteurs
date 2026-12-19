import { heeftOpenInvoer } from "@/lib/veiligMoment";

const RELOAD_GUARD_KEY = "terrevolt_chunk_reload_at";
const RELOAD_COOLDOWN_MS = 30_000;

const CHUNK_ERROR_PATTERNS = [
  "failed to fetch dynamically imported module",
  "importing a module script failed",
  "error loading dynamically imported module",
  "chunkloaderror",
  "loading chunk",
  "loading css chunk",
];

export function isChunkLoadError(error: unknown): boolean {
  if (!error) return false;
  const name = error instanceof Error ? error.name : "";
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : String((error as { message?: unknown })?.message ?? "");
  const haystack = `${name} ${message}`.toLowerCase();
  return CHUNK_ERROR_PATTERNS.some((pattern) => haystack.includes(pattern));
}

export async function clearAppCachesAndReload(targetUrl = "/"): Promise<void> {
  try {
    if ("serviceWorker" in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((reg) => reg.unregister().catch(() => false)));
    }
  } catch {
    // Negeer fouten bij service worker opruimen
  }
  try {
    if ("caches" in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key).catch(() => false)));
    }
  } catch {
    // Negeer fouten bij cache opruimen
  }
  window.location.replace(targetUrl);
}

export function tryAutoRecoverChunkError(
  error: unknown,
  now = Date.now(),
  reloadFn: (url: string) => void = (url) => {
    void clearAppCachesAndReload(url);
  },
): boolean {
  if (!isChunkLoadError(error)) return false;
  // Nooit vanzelf herladen terwijl er invoer of een venster open staat.
  if (heeftOpenInvoer()) return false;
  try {
    const last = Number(sessionStorage.getItem(RELOAD_GUARD_KEY) || "0");
    if (last > 0 && now - last < RELOAD_COOLDOWN_MS) {
      return false;
    }
    sessionStorage.setItem(RELOAD_GUARD_KEY, String(now));
  } catch {
    // Als sessionStorage niet beschikbaar is, niet oneindig herladen
    return false;
  }
  reloadFn(window.location.href);
  return true;
}

export function formatErrorSummary(error: Error | null): string {
  if (!error) return "";
  const label = error.name && error.name !== "Error" ? `${error.name}: ` : "";
  const msg = (error.message || "Onbekende fout").replace(/\s+/g, " ").trim();
  return `${label}${msg}`.slice(0, 140);
}