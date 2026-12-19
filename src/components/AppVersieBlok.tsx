import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { appUpdate } from "@/lib/appUpdateApp";
import type { PasToeUitkomst, UpdateBeheer, UpdateStand } from "@/lib/appUpdate";
import { uitkomstTekst, useUpdateStand } from "@/components/UpdateMelding";

const tijd = (t: number) => { const d = new Date(t); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };

export function versieStatusTekst(s: UpdateStand): string {
  if (s.status === "uit") return "Automatisch bijwerken werkt alleen in de gepubliceerde app.";
  if (s.status === "klaar") return "Er staat een nieuwe versie klaar.";
  if (s.status === "bijwerken") return "Werkboek wordt bijgewerkt.";
  if (s.status === "controleren") return "Controleren op updates…";
  if (s.status === "fout") return "Controleren is niet gelukt. Controleer je verbinding en probeer het opnieuw.";
  return s.laatstGecontroleerd ? `Je hebt de nieuwste versie · gecontroleerd om ${tijd(s.laatstGecontroleerd)}` : "Nog niet gecontroleerd op updates.";
}

/** Versie van de app met "Controleer op updates"; een klaarstaande versie kun je hier altijd alsnog installeren. */
export function AppVersieBlok({ donker, beheer = appUpdate }: { donker?: boolean; beheer?: UpdateBeheer }) {
  const stand = useUpdateStand(beheer);
  const [uitkomst, setUitkomst] = useState<PasToeUitkomst | null>(null);
  const klaar = stand.status === "klaar";
  const bezig = stand.status === "controleren" || stand.status === "bijwerken";
  const kleur = donker ? { tekst: "#fff", sub: "#C9DDF2", vlak: "#123459", knop: "#1A4675", knopTekst: "#fff" } : { tekst: "var(--text-primary, #1f2937)", sub: "var(--text-secondary, #6b7280)", vlak: "var(--bg-surface, #fff)", knop: "var(--bg-base, #f3f4f6)", knopTekst: "var(--text-primary, #1f2937)" };
  const actie = async () => {
    if (klaar) { beheer.heropen(); setUitkomst(await beheer.pasToe({ bevestigd: uitkomst === "bevestig" })); return; }
    setUitkomst(null);
    await beheer.controleer();
  };
  return (
    <section aria-label="Appversie" className="flex flex-col gap-3" style={{ background: kleur.vlak, borderRadius: 18, padding: 16, border: donker ? undefined : "1px solid var(--border, #e5e7eb)" }}>
      <div>
        <p className="md-num" style={{ fontSize: 15, fontWeight: 500, color: kleur.tekst, fontVariantNumeric: "tabular-nums" }}>Versie v{__APP_VERSION__} · {__BUILD_DATE__}</p>
        <p role="status" style={{ fontSize: 13, color: kleur.sub, lineHeight: 1.45, marginTop: 2 }}>{(klaar && uitkomstTekst(uitkomst)) || versieStatusTekst(stand)}</p>
      </div>
      {stand.status === "uit" ? null : (
        <button type="button" onClick={() => void actie()} disabled={bezig} className="inline-flex items-center justify-center gap-2 w-full"
          style={{ minHeight: 48, borderRadius: 14, fontSize: 15, fontWeight: 500, background: klaar ? "#18A84A" : kleur.knop, color: klaar ? "#081C33" : kleur.knopTekst, opacity: bezig ? 0.6 : 1 }}>
          <RefreshCw size={18} strokeWidth={2} aria-hidden className={bezig ? "animate-spin" : undefined} />
          {klaar ? (uitkomst === "bevestig" ? "Toch bijwerken" : "Nu bijwerken") : "Controleer op updates"}
        </button>
      )}
    </section>
  );
}
