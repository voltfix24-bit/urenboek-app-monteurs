import { useEffect, useState, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { appUpdate, koppelMutaties } from "@/lib/appUpdateApp";
import type { PasToeUitkomst, UpdateBeheer } from "@/lib/appUpdate";

export const useUpdateStand = (beheer: UpdateBeheer = appUpdate) => useSyncExternalStore(beheer.subscribe, beheer.getStand, beheer.getStand);

/** Wat de gebruiker leest als bijwerken nu niet (zonder meer) kan. */
export function uitkomstTekst(u: PasToeUitkomst | null): string | null {
  if (u === "bevestig") return "Je hebt nog invoer of een venster open. Sla eerst op of sluit het venster. Bij bijwerken gaat niet-opgeslagen invoer verloren.";
  if (u === "bezig") return "Er wordt nog iets opgeslagen. Probeer het zo opnieuw.";
  if (u === "ander_tabblad") return "In een ander tabblad staat nog invoer open. Rond die eerst af en probeer het daarna opnieuw.";
  if (u === "geen") return "Er staat nu geen nieuwe versie klaar.";
  return null;
}

/**
 * Start het gecontroleerd bijwerken en toont een blijvende melding zodra een nieuwe versie klaarstaat.
 * De pagina herlaadt nooit vanzelf terwijl er invoer open staat; "Later" verbergt de melding tot je hem bij Profiel heropent.
 */
export function UpdateMelding({ beheer = appUpdate }: { beheer?: UpdateBeheer }) {
  const queryClient = useQueryClient();
  const stand = useUpdateStand(beheer);
  const [uitkomst, setUitkomst] = useState<PasToeUitkomst | null>(null);

  useEffect(() => {
    koppelMutaties(() => queryClient.isMutating());
    void beheer.start();
  }, [beheer, queryClient]);
  useEffect(() => { if (stand.status !== "klaar") setUitkomst(null); }, [stand.status]);

  if ((stand.status !== "klaar" && stand.status !== "bijwerken") || stand.uitgesteld) return null;
  const bezig = stand.status === "bijwerken";
  const melding = uitkomstTekst(uitkomst);
  const werkBij = async (bevestigd: boolean) => setUitkomst(await beheer.pasToe({ bevestigd }));

  return (
    <div role="status" aria-live="polite" className="fixed inset-x-0 z-[60] px-3 pointer-events-none" style={{ bottom: "calc(env(safe-area-inset-bottom, 0px) + 76px)" }}>
      <div className="mx-auto pointer-events-auto flex flex-col gap-3" style={{ maxWidth: 420, background: "#0A2440", color: "#fff", border: "1px solid #2B5C8F", borderRadius: 18, padding: 16, boxShadow: "0 12px 28px rgba(3,10,22,0.45)", fontFamily: "'Plus Jakarta Sans', 'Hanken Grotesk', sans-serif" }}>
        <div className="flex items-start gap-3">
          <RefreshCw size={20} strokeWidth={2} color="#7BD99A" className={`shrink-0 mt-0.5${bezig ? " animate-spin" : ""}`} aria-hidden />
          <div className="min-w-0">
            <p style={{ fontSize: 15, fontWeight: 600 }}>{bezig ? "Werkboek wordt bijgewerkt" : "Nieuwe versie beschikbaar"}</p>
            <p style={{ fontSize: 13, color: "#C9DDF2", lineHeight: 1.45, marginTop: 2 }}>
              {bezig ? "De app opent zo opnieuw." : melding ?? "Werk bij om de nieuwste versie van Werkboek te gebruiken."}
            </p>
          </div>
        </div>
        {!bezig && (
          <div className="flex gap-2">
            <button type="button" onClick={() => beheer.later()} className="flex-1" style={{ minHeight: 48, borderRadius: 14, background: "#1A4675", color: "#fff", fontSize: 15, fontWeight: 500 }}>Later</button>
            <button type="button" onClick={() => void werkBij(uitkomst === "bevestig")} className="flex-1" style={{ minHeight: 48, borderRadius: 14, background: "#18A84A", color: "#081C33", fontSize: 15, fontWeight: 600 }}>
              {uitkomst === "bevestig" ? "Toch bijwerken" : "Nu bijwerken"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
