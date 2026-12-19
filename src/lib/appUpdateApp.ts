// De ene update-beheerder van de draaiende app, gekoppeld aan de browser.
import { maakUpdateBeheer, magServiceWorker } from "@/lib/appUpdate";
import { heeftOpenInvoer, isVeiligMoment } from "@/lib/veiligMoment";

let mutaties: () => number = () => 0;
/** De app geeft door hoeveel opslagacties er lopen; tijdens opslaan wordt nooit herladen. */
export const koppelMutaties = (fn: () => number) => { mutaties = fn; };

const inFrame = (() => { try { return window.self !== window.top; } catch { return true; } })();
const zichtbaar = () => document.visibilityState !== "hidden";

export const appUpdate = maakUpdateBeheer({
  toegestaan: magServiceWorker({ prod: import.meta.env.PROD, inFrame, hostname: window.location.hostname, zoek: window.location.search }),
  container: "serviceWorker" in navigator ? navigator.serviceWorker : undefined,
  nu: () => Date.now(),
  online: () => navigator.onLine !== false,
  zichtbaar,
  veilig: () => zichtbaar() && isVeiligMoment({ pad: window.location.pathname, mutaties: mutaties() }),
  openInvoer: () => heeftOpenInvoer(),
  mutaties: () => mutaties(),
  herlaad: () => window.location.reload(),
  opslag: (() => { try { return window.sessionStorage; } catch { return null; } })(),
  venster: window,
  document,
  kanaal: () => { try { return typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("tv-app-update"); } catch { return null; } },
  caches: "caches" in window ? window.caches : null,
  zetInterval: (f, ms) => window.setInterval(f, ms),
  wisInterval: (id) => window.clearInterval(id),
  wacht: (ms) => new Promise((r) => window.setTimeout(r, ms)),
});
