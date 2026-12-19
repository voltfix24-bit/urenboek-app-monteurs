import { useState } from "react";
import { RefreshCw, WifiOff, AlertTriangle } from "lucide-react";
import { useOnline, useVerversen } from "@/hooks/useSync";
import { syncTekst } from "@/lib/syncTekst";

/** Regel met de laatste geslaagde keer ophalen van de planning en een knop om nu te verversen. */
export function SyncBalk({ bijgewerktOp, offline, fout, bezig }: { bijgewerktOp: number | null; offline: boolean; fout: boolean; bezig: boolean }) {
  const ververs = useVerversen();
  const verbonden = useOnline();
  const [zelf, setZelf] = useState(false);
  const { toon, tekst } = syncTekst({ bijgewerktOp, offline: offline || !verbonden, fout, bezig: bezig || zelf, nu: Date.now() });
  const let_op = toon === "offline" || toon === "fout" || toon === "verouderd";
  const Icoon = toon === "offline" ? WifiOff : toon === "fout" || toon === "verouderd" ? AlertTriangle : null;
  const klik = async () => {
    if (zelf) return;
    setZelf(true);
    try { await ververs(); } finally { setZelf(false); }
  };
  return (
    <div className="flex items-center justify-between gap-2 mb-2" style={{ minHeight: 48 }}>
      <p role="status" className="md-num flex items-center gap-1.5 min-w-0" style={{ fontSize: 13, color: let_op ? "#F5B400" : "#9DB8D6" }}>
        {Icoon && <Icoon size={14} strokeWidth={2} className="shrink-0" aria-hidden />}
        <span className="truncate">{tekst}</span>
      </p>
      <button type="button" onClick={klik} disabled={zelf} aria-label="Planning verversen" className="inline-flex items-center justify-center rounded-xl shrink-0" style={{ width: 48, height: 48, background: "#1A4675" }}>
        <RefreshCw size={20} strokeWidth={2} color="#fff" aria-hidden className={bezig || zelf ? "animate-spin" : undefined} />
      </button>
    </div>
  );
}
