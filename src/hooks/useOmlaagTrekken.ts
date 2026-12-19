import { useEffect, useRef, useState } from "react";
import { heeftOpenInvoer } from "@/lib/veiligMoment";

export const TREK_DREMPEL = 64;

/**
 * Omlaag trekken om te verversen, alleen bovenaan de pagina en alleen als er geen venster of invoer open staat.
 * Geeft de trekafstand (0–drempel) terug voor de aanwijzer.
 */
export function useOmlaagTrekken(opVerversen: (() => unknown) | undefined): { afstand: number; bezig: boolean } {
  const [afstand, setAfstand] = useState(0);
  const [bezig, setBezig] = useState(false);
  const start = useRef<number | null>(null);
  const laatste = useRef(0);
  const fn = useRef(opVerversen);
  fn.current = opVerversen;
  const actief = !!opVerversen;

  useEffect(() => {
    if (!actief) return;
    const begin = (e: TouchEvent) => {
      start.current = window.scrollY <= 0 && e.touches.length === 1 && !heeftOpenInvoer() ? e.touches[0].clientY : null;
      laatste.current = 0;
    };
    const beweeg = (e: TouchEvent) => {
      if (start.current === null) return;
      if (window.scrollY > 0) { start.current = null; laatste.current = 0; setAfstand(0); return; }
      const d = Math.max(0, Math.min(TREK_DREMPEL, (e.touches[0].clientY - start.current) * 0.5));
      laatste.current = d;
      setAfstand(d);
    };
    const einde = () => {
      const genoeg = start.current !== null && laatste.current >= TREK_DREMPEL;
      start.current = null; laatste.current = 0; setAfstand(0);
      if (!genoeg || heeftOpenInvoer()) return;
      setBezig(true);
      Promise.resolve(fn.current?.()).catch(() => undefined).finally(() => setBezig(false));
    };
    window.addEventListener("touchstart", begin, { passive: true });
    window.addEventListener("touchmove", beweeg, { passive: true });
    window.addEventListener("touchend", einde);
    window.addEventListener("touchcancel", einde);
    return () => {
      window.removeEventListener("touchstart", begin);
      window.removeEventListener("touchmove", beweeg);
      window.removeEventListener("touchend", einde);
      window.removeEventListener("touchcancel", einde);
    };
  }, [actief]);

  return { afstand, bezig };
}
