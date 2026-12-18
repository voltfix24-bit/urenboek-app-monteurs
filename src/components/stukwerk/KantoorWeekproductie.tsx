// Kantoor › Weekproductie: hetzelfde weekoverzicht als de monteur ziet, met een monteurfilter. Alleen lezen.
import { useSearchParams } from "react-router-dom";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { useIsDesktop } from "@/hooks/useMonteurData";
import { useKantoorWeekproductie, useStukwerkMonteurs } from "@/hooks/useWeekproductie";
import { STUK_TYPES, typeNaam, type StukType } from "@/lib/stukwerk/notitie";
import { eersteAandachtType } from "@/lib/stukwerk/weekproductie";
import { WeekproductieDetail } from "./WeekproductieDetail";
import { WeekproductieOverzicht } from "./WeekproductieOverzicht";

const kaart = { background: "var(--bg-surface)", border: "1px solid var(--planning-border-soft)", borderRadius: 16 } as const;

export function KantoorWeekproductie({ weekStart }: { weekStart: string }) {
  const [params, setParams] = useSearchParams();
  const desktop = useIsDesktop();
  const monteurs = useStukwerkMonteurs();
  const lijst = monteurs.data ?? [];
  const monteurId = lijst.find((m) => m.id === params.get("monteur"))?.id ?? lijst[0]?.id ?? null;
  const { weekproductie: wp, isLoading, isError, refetch } = useKantoorWeekproductie(weekStart, monteurId);
  const zet = (sleutel: string, waarde: string | null) => setParams((p) => { const n = new URLSearchParams(p); if (waarde) n.set(sleutel, waarde); else n.delete(sleutel); return n; }, { replace: true });

  const ruw = params.get("type");
  const gevraagd = ruw && ruw in STUK_TYPES && wp?.regels.some((r) => r.type === ruw) ? (ruw as StukType) : null;
  // Op een breed scherm staat het eerste type met een afwijking alvast open; op een smal scherm pas na een tik.
  const gekozen = gevraagd ?? (desktop && wp ? eersteAandachtType(wp) : null);
  const regel = wp?.regels.find((r) => r.type === gekozen) ?? null;

  if (monteurs.isError || isError) return (
    <div style={kaart} className="p-4 text-sm" role="alert">De weekproductie kon niet worden geladen. Controleer de verbinding. <button type="button" className="underline ml-1" onClick={() => { monteurs.refetch(); refetch(); }}>Opnieuw proberen</button></div>
  );
  if (monteurs.isLoading || isLoading) return <div style={{ ...kaart, minHeight: 200 }} aria-busy="true" aria-label="Weekproductie laden" />;
  if (!lijst.length) return <div style={kaart} className="p-4 text-sm">Er is niemand met een actieve stukwerkinstelling.</div>;

  return (
    <div className="flex flex-col gap-4">
      <label className="flex items-center gap-2 text-sm" style={{ color: "var(--text-muted)" }}>
        Monteur
        <select aria-label="Monteur" value={monteurId ?? ""} onChange={(e) => setParams((p) => { const n = new URLSearchParams(p); n.set("monteur", e.target.value); n.delete("type"); return n; }, { replace: true })}
          className="rounded-lg px-3 font-semibold" style={{ height: 44, border: "1px solid var(--planning-border-soft)", background: "var(--bg-surface)", color: "var(--text-primary)" }}>
          {lijst.map((m) => <option key={m.id} value={m.id}>{m.naam}</option>)}
        </select>
      </label>
      {wp && (
        <div className="flex gap-5 items-start">
          <div className="flex-1 min-w-0"><WeekproductieOverzicht wp={wp} thema="licht" kantoor gekozen={gekozen} onKies={(t) => zet("type", t)} /></div>
          <aside aria-label="Details per type" className="hidden lg:block shrink-0 sticky top-4" style={{ width: 340, background: "var(--bg-surface-2)", borderRadius: 16, padding: 14, maxHeight: "calc(100vh - 32px)", overflowY: "auto" }}>
            {regel ? <WeekproductieDetail regel={regel} thema="licht" /> : <p className="text-sm" style={{ color: "var(--text-muted)" }}>Kies een type om te zien op welke dag, bij welke klus en met welke mofcode het is uitgevoerd.</p>}
          </aside>
        </div>
      )}
      <BottomSheet open={!desktop && !!gevraagd && !!regel} onClose={() => zet("type", null)} title={regel ? typeNaam(regel.type) : undefined} ariaLabel="Details per type">
        {regel && <WeekproductieDetail regel={regel} thema="licht" metTitel={false} />}
      </BottomSheet>
    </div>
  );
}
